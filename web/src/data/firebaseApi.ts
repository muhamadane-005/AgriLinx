import {
  collection, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc, where, writeBatch, type Firestore,
} from 'firebase/firestore';
import type { DroneAction } from '../domain/droneRules';
import type { AuditEntry, Client, Drone, DroneHistoryEntry, Farm, FollowUp, Installation, Mission, Observation, Parcel, UserProfile } from '../domain/types';
import {
  ApiError, type AddFollowUpInput, type AdminApi, type ApiErrorCode, type ClientInput, type CreateUserInput, type FarmInput, type FinalizeInput,
  type ParcelInput, type ProfilePrefs, type RegisterDroneInput, type SetStatusInput,
} from './types';

/** Appelle une Cloud Function (injectable pour les tests). */
export type CallFn = <T>(name: string, data: unknown) => Promise<T>;

const KNOWN: ApiErrorCode[] = ['not_found', 'invalid', 'forbidden', 'conflict', 'bad_state', 'bad_activation'];

/** Traduit une erreur Firebase / Functions en ApiError stable (le code métier est dans details.code). */
export function mapFirebaseError(e: unknown): ApiError {
  const err = e as { code?: string; details?: { code?: string }; message?: string };
  const detail = err.details?.code as ApiErrorCode | undefined;
  if (detail && KNOWN.includes(detail)) return new ApiError(detail, err.message);
  const code = err.code ?? '';
  if (code.endsWith('permission-denied')) return new ApiError('forbidden', err.message);
  if (code.endsWith('not-found')) return new ApiError('not_found', err.message);
  if (code.endsWith('unavailable') || code.endsWith('network-request-failed')) return new ApiError('network', err.message);
  return new ApiError('unknown', err.message);
}

/** Les écritures sensibles (drones, comptes) passent par les Cloud Functions ; les lectures par Firestore. */
export function createFirebaseAdminApi(deps: { db: Firestore; call: CallFn; mediaUrl?: (path: string) => Promise<string>; authorUid?: () => string }): AdminApi {
  const { db, call, mediaUrl } = deps;
  const guard = async <T,>(fn: () => Promise<T>): Promise<T> => {
    try { return await fn(); } catch (e) { throw e instanceof ApiError ? e : mapFirebaseError(e); }
  };
  const list = async <T extends { id: string }>(path: string): Promise<T[]> =>
    (await getDocs(collection(db, path))).docs.map((d) => ({ ...d.data(), id: d.id }) as unknown as T);
  const nowIso = () => new Date().toISOString();
  const listWhere = async <T extends { id: string }>(path: string, filters: Record<string, string | undefined>): Promise<T[]> => {
    // Les règles n'autorisent un agriculteur qu'à lire ses propres documents : la requête doit filtrer sur clientId.
    const constraints = Object.entries(filters).filter(([, v]) => v !== undefined).map(([k, v]) => where(k, '==', v));
    return (await getDocs(query(collection(db, path), ...constraints))).docs.map((d) => ({ ...d.data(), id: d.id }) as unknown as T);
  };
  const authorUid = (): string => deps.authorUid?.() ?? '';

  return {
    mode: 'production',
    listClients: () => guard(() => list<Client>('clients')),
    saveClient: (input: ClientInput, id) => guard(async () => {
      const ref = id ? doc(db, 'clients', id) : doc(collection(db, 'clients'));
      const data = { ...input, id: ref.id, updatedAt: nowIso(), ...(id ? {} : { origin: 'production', createdAt: nowIso() }) };
      // Firestore refuse les valeurs undefined.
      const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
      await setDoc(ref, clean, { merge: true });
      return clean as unknown as Client;
    }),
    listFarms: () => guard(() => list<Farm>('farms')),
    saveFarm: (input: FarmInput, id) => guard(async () => {
      const ref = id ? doc(db, 'farms', id) : doc(collection(db, 'farms'));
      const data = { ...input, id: ref.id, updatedAt: nowIso(), ...(id ? {} : { origin: 'production', createdAt: nowIso() }) };
      const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
      await setDoc(ref, clean, { merge: true });
      return clean as unknown as Farm;
    }),
    listDrones: () => guard(() => list<Drone>('drones')),
    droneHistory: (droneId) => guard(async () =>
      (await getDocs(query(collection(db, `drones/${droneId}/history`), orderBy('at', 'desc')))).docs.map((d) => d.data() as DroneHistoryEntry)),
    registerDrone: (input: RegisterDroneInput) => guard(async () => {
      const r = await call<{ droneId: string; activationSecret: string }>('registerDroneFn', input);
      const drones = await list<Drone>('drones');
      return { drone: drones.find((d) => d.id === r.droneId)!, activationSecret: r.activationSecret };
    }),
    droneAction: (droneId: string, action: DroneAction, activationSecret?: string) =>
      guard(async () => { await call('droneActionFn', { droneId, action, activationSecret }); }),
    saveDroneConfig: (droneId, config) => guard(async () => { await call('saveDroneConfigFn', { droneId, config }); }),
    listUsers: () => guard(() => list<UserProfile>('users')),
    createUser: (input: CreateUserInput) => guard(() => call<{ uid: string; temporaryPassword: string }>('createUser', input)),
    setUserDisabled: (uid, disabled) => guard(async () => { await call('setUserDisabledFn', { uid, disabled }); }),
    listParcels: (f) => guard(async () => {
      // Les règles n'autorisent un agriculteur qu'à lire ses parcelles : la requête doit filtrer sur clientId.
      const c = [collection(db, 'parcels')] as const;
      const constraints = [...(f?.clientId ? [where('clientId', '==', f.clientId)] : []), ...(f?.farmId ? [where('farmId', '==', f.farmId)] : [])];
      return (await getDocs(query(c[0], ...constraints))).docs.map((d) => ({ ...d.data(), id: d.id }) as unknown as Parcel);
    }),
    saveParcel: (input: ParcelInput, id) => guard(() => call<{ id: string; areaSquareMeters: number }>('saveParcelFn', { parcel: input, id })),
    deleteParcel: (id) => guard(async () => { await call('deleteParcelFn', { id }); }),
    getInstallation: (clientId) => guard(async () => {
      const snap = await getDoc(doc(db, 'installations', clientId));
      return snap.exists() ? (snap.data() as Installation) : null;
    }),
    finalizeInstallation: (input: FinalizeInput) => guard(() => call<Installation>('finalizeInstallationFn', input)),
    listMissions: (f) => guard(() => listWhere<Mission>('missions', { clientId: f?.clientId })),
    listObservations: (f) => guard(() => listWhere<Observation>('observations', { clientId: f?.clientId, missionId: f?.missionId, parcelId: f?.parcelId })),
    listFollowUps: (f) => guard(() => listWhere<FollowUp>('followups', { clientId: f?.clientId, observationId: f?.observationId })),
    setObservationStatus: (input: SetStatusInput) => guard(async () => {
      // Statut + trace de suivi dans une même écriture groupée : les deux réussissent ou aucun.
      const batch = writeBatch(db);
      const at = nowIso();
      const fu = doc(collection(db, 'followups'));
      batch.update(doc(db, 'observations', input.observationId), { status: input.status, updatedAt: at });
      batch.set(fu, { id: fu.id, clientId: input.clientId, observationId: input.observationId, authorId: authorUid(), kind: input.kind, comment: (input.comment ?? '').trim().slice(0, 1000), statusTo: input.status, origin: 'production', createdAt: at, updatedAt: at });
      await batch.commit();
    }),
    addFollowUp: (input: AddFollowUpInput) => guard(async () => {
      const text = input.comment.trim();
      if (!text) throw new ApiError('invalid', 'Le commentaire est vide');
      const ref = doc(collection(db, 'followups'));
      const at = nowIso();
      const data = { id: ref.id, clientId: input.clientId, observationId: input.observationId, authorId: authorUid(), kind: input.kind, comment: text.slice(0, 1000), origin: 'production', createdAt: at, updatedAt: at };
      await setDoc(ref, data);
      return data as unknown as FollowUp;
    }),
    getProfile: (uid) => guard(async () => {
      const snap = await getDoc(doc(db, 'users', uid));
      return snap.exists() ? ({ ...snap.data(), id: snap.id } as unknown as UserProfile) : null;
    }),
    updateProfile: (uid, prefs: ProfilePrefs) => guard(async () => { await updateDoc(doc(db, 'users', uid), { locale: prefs.locale, voice: prefs.voice, updatedAt: nowIso() }); }),
    resolveMedia: async (path) => {
      if (!mediaUrl) return null;
      try { return await mediaUrl(path); } catch { return null; } // image absente ou inaccessible : l'interface affiche un espace réservé
    },
    recentAudit: (n) => guard(async () =>
      (await getDocs(query(collection(db, 'auditLogs'), orderBy('at', 'desc'), limit(n)))).docs
        .map((d) => ({ ...d.data(), id: d.id }) as unknown as AuditEntry)),
    counts: () => guard(async () => {
      const n = async (c: string) => (await getCountFromServer(collection(db, c))).data().count;
      const [parcels, missions, observations] = await Promise.all([n('parcels'), n('missions'), n('observations')]);
      return { parcels, missions, observations };
    }),
  };
}
