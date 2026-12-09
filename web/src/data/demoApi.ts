import { nextDroneState, type DroneAction } from '../domain/droneRules';
import { DomainError } from '../domain/errors';
import { canCreateRole, canManageUser, requireDroneActionRole, requireRole, type Actor } from '../domain/permissions';
import { areaSquareMeters } from '../geo/area';
import { closeRing, openRing } from '../geo/types';
import { validateRing } from '../geo/validate';
import { canFarmerSetStatus } from '../domain/observations';
import { normalizeDroneConfig } from '../domain/droneConfig';
import type {
  AuditEntry, Client, Drone, DroneHistoryEntry, Farm, FollowUp, Installation, Mission, Observation, Parcel, SymptomCode, UserProfile,
} from '../domain/types';
import { demoImage } from './demoMedia';
import {
  ApiError, type AddFollowUpInput, type AdminApi, type ApiErrorCode, type ClientInput, type CreateUserInput, type FarmInput, type FinalizeInput,
  type ParcelInput, type ProfilePrefs, type RegisterDroneInput, type SetStatusInput,
} from './types';

/**
 * Implémentation de DÉMONSTRATION : tout est en mémoire, fictif (origin = 'demo') et réinitialisé au
 * rechargement. Elle applique les mêmes règles métier que les Cloud Functions, mais ne prouve rien
 * sur le comportement réel du serveur.
 */
const now = () => new Date().toISOString();
const clone = <T,>(v: T): T => structuredClone(v);

function toApiError(e: unknown): never {
  if (e instanceof DomainError) throw new ApiError(e.code as ApiErrorCode, e.message);
  throw e;
}

export function createDemoApi(getActor: () => Actor | null): AdminApi {
  const t0 = '2026-03-01T09:00:00.000Z';
  const base = { origin: 'demo' as const, createdAt: t0, updatedAt: t0 };

  const clients = new Map<string, Client>();
  const farms = new Map<string, Farm>();
  const drones = new Map<string, Drone>();
  const secrets = new Map<string, string>();
  const history = new Map<string, DroneHistoryEntry[]>();
  const users = new Map<string, UserProfile>();
  const parcels = new Map<string, Parcel>();
  const installations = new Map<string, Installation>();
  const missions = new Map<string, Mission>();
  const observations = new Map<string, Observation>();
  const followUps = new Map<string, FollowUp>();
  const audits: AuditEntry[] = [];
  let droneCounter = 0;
  let seq = 0;

  const addDemoDrone = (serial: string, model: string): Drone => {
    droneCounter += 1;
    const id = `AGL-${String(droneCounter).padStart(6, '0')}`;
    const secret = `AGLK-DEMO-${String(droneCounter).padStart(4, '0')}`;
    const d: Drone = { ...base, id, agrilynxId: id, manufacturerSerial: serial, model, status: 'in_stock', activationKeyFingerprint: 'demo' + droneCounter };
    drones.set(id, d); secrets.set(id, secret);
    history.set(id, [{ at: t0, by: 'demo-admin', action: 'registered', to: { status: 'in_stock' } }]);
    return d;
  };

  // --- Jeu de données fictif ---
  const seedClient = (id: string, firstName: string, lastName: string, farmName: string, status: Client['status'], locality: string): void => {
    clients.set(id, { ...base, id, firstName, lastName, farmName, phone: '+221 70 000 00 0' + id.slice(-1), locality, status });
  };
  seedClient('demo-client-1', 'Mamadou', 'Diallo', 'Ferme Diallo (fictive)', 'active', 'Kaffrine (fictif)');
  seedClient('demo-client-2', 'Fatou', 'Ndiaye', 'Jardin Ndiaye (fictif)', 'configuring', 'Thiès (fictif)');
  seedClient('demo-client-3', 'Ousmane', 'Sow', 'Champs Sow (fictifs)', 'registered', 'Saint-Louis (fictif)');
  seedClient('demo-client-4', 'Aminata', 'Ba', 'Ferme Ba (fictive)', 'prospect', 'Louga (fictif)');
  farms.set('demo-farm-1', { ...base, id: 'demo-farm-1', clientId: 'demo-client-1', name: 'Ferme Diallo (fictive)', ownerName: 'Mamadou Diallo', locality: 'Kaffrine (fictif)' });
  farms.set('demo-farm-2', { ...base, id: 'demo-farm-2', clientId: 'demo-client-2', name: 'Jardin Ndiaye (fictif)', ownerName: 'Fatou Ndiaye', locality: 'Thiès (fictif)' });
  const d1 = addDemoDrone('DEMO-SN-001', 'Drone démo X1');
  addDemoDrone('DEMO-SN-002', 'Drone démo X1');
  addDemoDrone('DEMO-SN-003', 'Drone démo X1');
  Object.assign(d1, { status: 'associated', clientId: 'demo-client-1', farmId: 'demo-farm-1', soldAt: t0 });
  clients.get('demo-client-1')!.droneId = d1.id;
  history.get(d1.id)!.push({ at: t0, by: 'demo-tech', action: 'associate', from: { status: 'in_stock', clientId: null, farmId: null }, to: { status: 'associated', clientId: 'demo-client-1', farmId: 'demo-farm-1' } });
  users.set('demo-tech', { ...base, id: 'demo-tech', email: 'technicien@demo.agrilynx.test', displayName: 'Moussa Démo (technicien)', role: 'technician', locale: 'fr', voice: 'synthesis', disabled: false });
  users.set('demo-farmer', { ...base, id: 'demo-farmer', email: 'agriculteur@demo.agrilynx.test', displayName: 'Ferme Diallo (démo)', role: 'farmer', clientId: 'demo-client-1', locale: 'fr', voice: 'synthesis', disabled: false });
  // Parcelles FICTIVES (coordonnées inventées près d'un point de démonstration).
  const demoRing = (lat: number, lng: number, w: number, h: number) => {
    const dx = w / 2 / 107800, dy = h / 2 / 110700;
    return closeRing([{ lng: lng - dx, lat: lat - dy }, { lng: lng + dx, lat: lat - dy }, { lng: lng + dx, lat: lat + dy }, { lng: lng - dx, lat: lat + dy }]);
  };
  for (const [id, name, crop, lng, w, h] of [['demo-parcel-1', 'Parcelle A (fictive)', 'Tomates', -15.55, 120, 80], ['demo-parcel-2', 'Parcelle B (fictive)', 'Oignons', -15.548, 60, 60]] as const) {
    const ring = demoRing(14.1, lng, w, h);
    parcels.set(id, { ...base, id, clientId: 'demo-client-1', farmId: 'demo-farm-1', name, crop, ring, areaSquareMeters: areaSquareMeters(openRing(ring)), surveyMethod: 'map_draw' });
  }
  // Missions et observations FICTIVES (simulation : aucun vol réel, aucun modèle d'IA réel).
  const ago = (days: number, hours = 0) => new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString();
  const mk = (id: string, status: Mission['status'], daysAgo: number, parcelIds: string[], extra: Partial<Mission> = {}): void => {
    const startedAt = ago(daysAgo);
    missions.set(id, { ...base, id, clientId: 'demo-client-1', droneId: d1.id, parcelIds, startedAt, endedAt: new Date(Date.parse(startedAt) + 24 * 60000).toISOString(), status, storagePaths: [], manifestVersion: '1.0-demo', createdAt: startedAt, updatedAt: startedAt, ...extra });
  };
  mk('demo-mission-1', 'completed', 21, ['demo-parcel-1', 'demo-parcel-2']);
  mk('demo-mission-2', 'completed', 7, ['demo-parcel-1', 'demo-parcel-2']);
  mk('demo-mission-3', 'processing', 3, ['demo-parcel-1']);
  mk('demo-mission-4', 'failed', 10, ['demo-parcel-2'], { errorMessage: 'Fichier vidéo incomplet : somme de contrôle incorrecte (transfert à refaire).' });
  const ob = (id: string, mission: string, parcelId: string, symptom: SymptomCode, confidence: number, status: Observation['status'], daysAgo: number, lng: number, lat: number, source: Observation['positionSource'], unc?: number): void => {
    const at = ago(daysAgo);
    observations.set(id, {
      ...base, id, clientId: 'demo-client-1', missionId: mission, parcelId, imagePath: `demo/${id}`, sourceVideoPath: `demo/${mission}/video-1`, videoTimeSeconds: 40 + daysAgo * 3,
      symptom, confidence, position: { lng, lat }, ...(unc !== undefined ? { positionUncertaintyMeters: unc } : {}), positionSource: source,
      modelVersion: 'demo-simulated-0', simulated: true, status, createdAt: at, updatedAt: at,
    });
  };
  ob('demo-obs-1', 'demo-mission-1', 'demo-parcel-1', 'yellowing', 0.62, 'resolved', 21, -15.5503, 14.1002, 'plant_estimate', 4);
  ob('demo-obs-2', 'demo-mission-2', 'demo-parcel-1', 'yellowing', 0.74, 'monitoring', 7, -15.55025, 14.10024, 'plant_estimate', 3);
  ob('demo-obs-3', 'demo-mission-2', 'demo-parcel-1', 'leaf_spots', 0.88, 'new', 7, -15.5496, 14.0998, 'plant_estimate', 5);
  ob('demo-obs-4', 'demo-mission-2', 'demo-parcel-2', 'wilting', 0.55, 'new', 7, -15.5481, 14.1001, 'drone_position');
  ob('demo-obs-5', 'demo-mission-2', 'demo-parcel-2', 'growth_anomaly', 0.91, 'new', 7, -15.5479, 14.0998, 'plant_estimate', 6);
  ob('demo-obs-6', 'demo-mission-1', 'demo-parcel-2', 'necrosis', 0.47, 'unconfirmed', 21, -15.5482, 14.0999, 'plant_estimate', 5);
  const fu = (id: string, obsId: string, kind: FollowUp['kind'], comment: string, daysAgo: number, statusTo?: Observation['status']): void => {
    followUps.set(id, { ...base, id, clientId: 'demo-client-1', observationId: obsId, authorId: 'demo-farmer', kind, comment, ...(statusTo ? { statusTo } : {}), createdAt: ago(daysAgo), updatedAt: ago(daysAgo) });
  };
  fu('demo-fu-1', 'demo-obs-1', 'intervention', 'Arrosage ajusté sur cette zone (déclaré par l\'agriculteur).', 19);
  fu('demo-fu-2', 'demo-obs-1', 'status_change', '', 14, 'resolved');
  fu('demo-fu-3', 'demo-obs-6', 'error_report', 'Il n\'y a rien d\'anormal à cet endroit.', 20, 'unconfirmed');
  fu('demo-fu-4', 'demo-obs-2', 'comment', 'Les feuilles du bas sont encore jaunes cette semaine.', 5);
  audits.push({ id: 'a0', at: t0, actorUid: 'demo-admin', actorRole: 'admin', action: 'drone.register', target: { type: 'drone', id: d1.id } });

  const actor = (): Actor => {
    const a = getActor();
    if (!a) throw new ApiError('forbidden', 'Non connecté');
    return a;
  };
  /** Client effectivement lu : le personnel peut tout lire ; un agriculteur seulement le sien, qu'il doit indiquer. */
  const scopeClient = (requested?: string): string | undefined => {
    const a = actor();
    if (a.role !== 'farmer' && a.role !== 'advisor') return requested;
    const mine = users.get(a.uid)?.clientId;
    if (!mine || requested !== mine) throw new ApiError('forbidden', 'Lecture limitée à votre exploitation');
    return mine;
  };
  const audit = (a: Actor, action: string, type: string, id: string) =>
    audits.unshift({ id: `a${++seq}`, at: now(), actorUid: a.uid, actorRole: a.role, action, target: { type, id } });
  const run = async <T,>(fn: () => T): Promise<T> => {
    try { return fn(); } catch (e) { return toApiError(e); }
  };

  return {
    mode: 'demo',
    listClients: async () => clone([...clients.values()]),
    saveClient: (input: ClientInput, id) => run(() => {
      const a = actor(); requireRole(a, ['super_admin', 'admin', 'technician']);
      if (!input.lastName.trim() || !input.farmName.trim()) throw new DomainError('invalid', 'Nom et exploitation obligatoires');
      const prev = id ? clients.get(id) : undefined;
      if (id && !prev) throw new DomainError('not_found', 'Client introuvable');
      const c: Client = prev
        ? { ...prev, ...input, updatedAt: now() }
        : { ...input, id: `demo-client-${++seq + 100}`, origin: 'demo', createdAt: now(), updatedAt: now() };
      clients.set(c.id, c);
      return clone(c);
    }),
    listFarms: async () => clone([...farms.values()]),
    saveFarm: (input: FarmInput, id) => run(() => {
      const a = actor(); requireRole(a, ['super_admin', 'admin', 'technician']);
      if (!clients.has(input.clientId)) throw new DomainError('not_found', 'Client introuvable');
      if (!input.name.trim()) throw new DomainError('invalid', "Nom de l'exploitation obligatoire");
      const prev = id ? farms.get(id) : undefined;
      const f: Farm = prev
        ? { ...prev, ...input, updatedAt: now() }
        : { ...input, id: `demo-farm-${++seq + 100}`, origin: 'demo', createdAt: now(), updatedAt: now() };
      farms.set(f.id, f);
      return clone(f);
    }),
    listDrones: async () => clone([...drones.values()]),
    droneHistory: async (id) => clone(history.get(id) ?? []).reverse(),
    registerDrone: (input: RegisterDroneInput) => run(() => {
      const a = actor(); requireRole(a, ['super_admin', 'admin']);
      const serial = input.manufacturerSerial.trim();
      if (!serial || !input.model.trim()) throw new DomainError('invalid', 'Numéro de série et modèle obligatoires');
      if ([...drones.values()].some((d) => d.manufacturerSerial.toLowerCase() === serial.toLowerCase())) {
        throw new DomainError('conflict', `Le numéro de série « ${serial} » est déjà enregistré`);
      }
      const d = addDemoDrone(serial, input.model.trim());
      audit(a, 'drone.register', 'drone', d.id);
      return { drone: clone(d), activationSecret: secrets.get(d.id)! };
    }),
    droneAction: (droneId: string, action: DroneAction, activationSecret?: string) => run(() => {
      const a = actor(); requireDroneActionRole(a, action);
      const drone = drones.get(droneId);
      if (!drone) throw new DomainError('not_found', `Drone introuvable : ${droneId}`);
      if (action.type === 'associate' || action.type === 'reassign') {
        if (!activationSecret || activationSecret.trim() !== secrets.get(droneId)) {
          throw new DomainError('bad_activation', "Secret d'activation invalide : l'identité du drone n'est pas prouvée");
        }
        const client = clients.get(action.clientId);
        if (!client) throw new DomainError('not_found', 'Client introuvable');
        if (farms.get(action.farmId)?.clientId !== action.clientId) throw new DomainError('invalid', "Cette exploitation n'appartient pas à ce client");
        if (client.status === 'suspended') throw new DomainError('bad_state', 'Le compte client est suspendu');
        if (client.droneId && client.droneId !== droneId) throw new DomainError('conflict', `Ce client a déjà un drone actif (${client.droneId})`);
      }
      const patch = nextDroneState(drone, action);
      const from = { status: drone.status, clientId: drone.clientId ?? null, farmId: drone.farmId ?? null };
      if (drone.clientId && patch.clientId !== drone.clientId) delete clients.get(drone.clientId)!.droneId;
      if (patch.clientId) clients.get(patch.clientId)!.droneId = droneId;
      drone.status = patch.status;
      drone.clientId = patch.clientId ?? undefined;
      drone.farmId = patch.farmId ?? undefined;
      drone.statusBeforeSuspension = patch.statusBeforeSuspension ?? undefined;
      drone.updatedAt = now();
      history.get(droneId)!.push({
        at: now(), by: a.uid, action: action.type, from,
        to: { status: patch.status, clientId: patch.clientId, farmId: patch.farmId },
        ...(action.type === 'suspend' ? { note: action.reason } : {}),
      });
      audit(a, `drone.${action.type}`, 'drone', droneId);
    }),
    saveDroneConfig: (droneId, config) => run(() => {
      const a = actor(); requireRole(a, ['super_admin', 'admin', 'technician']);
      const c = normalizeDroneConfig(config);
      const drone = drones.get(droneId);
      if (!drone) throw new DomainError('not_found', `Drone introuvable : ${droneId}`);
      if (a.role === 'technician' && drone.status !== 'associated') throw new DomainError('forbidden', 'Un technicien ne configure que les drones associés à un client');
      if (drone.status === 'retired') throw new DomainError('bad_state', 'Ce drone est retiré du service');
      drone.config = { ...c, updatedAt: now(), updatedBy: a.uid };
      drone.updatedAt = now();
      audit(a, 'drone.config', 'drone', droneId);
    }),
    listUsers: async () => clone([...users.values()]),
    createUser: (input: CreateUserInput) => run(() => {
      const a = actor();
      const email = input.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new DomainError('invalid', 'Adresse e-mail invalide');
      if (!input.displayName.trim()) throw new DomainError('invalid', 'Nom obligatoire');
      if (!canCreateRole(a, input.role)) throw new DomainError('forbidden', 'Création de ce type de compte non autorisée');
      const needsClient = input.role === 'farmer' || input.role === 'advisor';
      if (needsClient && !input.clientId) throw new DomainError('invalid', 'Un compte agriculteur ou conseiller doit être rattaché à un client');
      if (needsClient && !clients.has(input.clientId!)) throw new DomainError('not_found', 'Client introuvable');
      if (!needsClient && input.clientId) throw new DomainError('invalid', 'Seuls les agriculteurs et conseillers sont rattachés à un client');
      if ([...users.values()].some((u) => u.email === email)) throw new DomainError('conflict', 'Un compte existe déjà avec cette adresse e-mail');
      const uid = `demo-user-${++seq}`;
      users.set(uid, { ...base, id: uid, email, displayName: input.displayName.trim(), role: input.role, ...(needsClient ? { clientId: input.clientId } : {}), locale: input.locale ?? 'fr', voice: 'synthesis', disabled: false, createdAt: now(), updatedAt: now() });
      audit(a, 'user.create', 'user', uid);
      return { uid, temporaryPassword: `demo-${uid}-fictif` };
    }),
    setUserDisabled: (uid, disabled) => run(() => {
      const a = actor();
      if (uid === a.uid) throw new DomainError('invalid', 'Vous ne pouvez pas désactiver votre propre compte');
      const u = users.get(uid);
      if (!u) throw new DomainError('not_found', 'Utilisateur introuvable');
      if (!canManageUser(a, u.role)) throw new DomainError('forbidden', 'Gestion de ce type de compte non autorisée');
      u.disabled = disabled; u.updatedAt = now();
      audit(a, disabled ? 'user.disable' : 'user.enable', 'user', uid);
    }),
    listParcels: async (f) => clone([...parcels.values()].filter((p) => (!f?.clientId || p.clientId === f.clientId) && (!f?.farmId || p.farmId === f.farmId))),
    saveParcel: (input: ParcelInput, id) => run(() => {
      const a = actor(); requireRole(a, ['super_admin', 'admin', 'technician']);
      if (!input.name.trim() || !input.crop.trim()) throw new DomainError('invalid', 'Nom de la parcelle et culture obligatoires');
      const open = openRing(input.ring.map(({ lng, lat }) => ({ lng, lat })));
      const check = validateRing(open);
      if (!check.ok) throw new DomainError('invalid', `Géométrie refusée : ${check.errors.join(', ')}`);
      if (farms.get(input.farmId)?.clientId !== input.clientId) throw new DomainError('invalid', "Cette exploitation n'appartient pas à ce client");
      const prev = id ? parcels.get(id) : undefined;
      if (id && !prev) throw new DomainError('not_found', 'Parcelle introuvable');
      if (prev && (prev.clientId !== input.clientId || prev.farmId !== input.farmId)) throw new DomainError('invalid', "Une parcelle ne peut pas changer d'exploitation");
      const area = areaSquareMeters(open); // recalculée, comme sur le serveur
      const { ring: _r, ...rest } = input;
      const p: Parcel = {
        ...rest, ring: closeRing(open), areaSquareMeters: area, id: prev?.id ?? `demo-parcel-${++seq + 100}`,
        origin: 'demo', createdAt: prev?.createdAt ?? now(), updatedAt: now(),
      };
      parcels.set(p.id, p);
      audit(a, id ? 'parcel.update' : 'parcel.create', 'parcel', p.id);
      return { id: p.id, areaSquareMeters: area };
    }),
    deleteParcel: (id) => run(() => {
      const a = actor(); requireRole(a, ['super_admin', 'admin']);
      if (!parcels.delete(id)) throw new DomainError('not_found', 'Parcelle introuvable');
      audit(a, 'parcel.delete', 'parcel', id);
    }),
    getInstallation: async (clientId) => clone(installations.get(clientId) ?? null),
    finalizeInstallation: (input: FinalizeInput) => run(() => {
      const a = actor(); requireRole(a, ['super_admin', 'admin', 'technician']);
      const client = clients.get(input.clientId);
      const farm = farms.get(input.farmId);
      if (!client) throw new DomainError('not_found', 'Client introuvable');
      if (!farm) throw new DomainError('not_found', 'Exploitation introuvable');
      if (farm.clientId !== client.id) throw new DomainError('invalid', "Cette exploitation n'appartient pas à ce client");
      if (client.status === 'suspended') throw new DomainError('bad_state', 'Le compte client est suspendu');
      if (installations.get(client.id)?.status === 'completed') throw new DomainError('conflict', 'Cette installation est déjà validée');
      const list = [...parcels.values()].filter((p) => p.farmId === farm.id);
      if (list.length === 0) throw new DomainError('bad_state', 'Aucune parcelle enregistrée pour cette exploitation');
      const drone = [...drones.values()].find((d) => d.status === 'associated' && d.clientId === client.id && d.farmId === farm.id);
      if (!drone) throw new DomainError('bad_state', 'Aucun drone associé à cette exploitation');
      if (input.syncNotTestedAcknowledged !== true) throw new DomainError('invalid', "La synchronisation du drone n'a pas été testée : le technicien doit le reconnaître explicitement");
      const at = now();
      const installation: Installation = {
        clientId: client.id, farmId: farm.id, status: 'completed', completedAt: at, completedBy: a.uid, origin: 'demo',
        report: {
          version: 1, generatedAt: at,
          client: { id: client.id, name: `${client.firstName} ${client.lastName}`.trim(), farmName: client.farmName, phone: client.phone, locality: client.locality },
          farm: { id: farm.id, name: farm.name, ownerName: farm.ownerName, locality: farm.locality, ...(farm.center ? { center: farm.center } : {}) },
          parcels: list.map((p) => ({ id: p.id, name: p.name, crop: p.crop, variety: p.variety, plantedAt: p.plantedAt, areaSquareMeters: p.areaSquareMeters, surveyMethod: p.surveyMethod, surveyAccuracyMeters: p.surveyAccuracyMeters, areaUncertaintySquareMeters: p.areaUncertaintySquareMeters })),
          totalAreaSquareMeters: list.reduce((s, p) => s + p.areaSquareMeters, 0),
          drone: { id: drone.agrilynxId, model: drone.model, manufacturerSerial: drone.manufacturerSerial, activationKeyFingerprint: drone.activationKeyFingerprint ?? '', ...(drone.config ? { config: clone(drone.config) } : {}) },
          technician: { uid: a.uid, name: users.get(a.uid)?.displayName ?? a.uid },
          syncTest: 'not_tested', ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
        },
      };
      installations.set(client.id, installation);
      client.status = 'install_done'; client.updatedAt = at;
      audit(a, 'installation.finalize', 'client', client.id);
      return clone(installation);
    }),
    // Comme les règles Firestore : un agriculteur ne lit que son exploitation, et doit la nommer explicitement.
    listMissions: async (f) => { const c = scopeClient(f?.clientId); return clone([...missions.values()].filter((m) => !c || m.clientId === c)); },
    listObservations: async (f) => {
      const c = scopeClient(f?.clientId);
      return clone([...observations.values()].filter((o) => (!c || o.clientId === c) && (!f?.missionId || o.missionId === f.missionId) && (!f?.parcelId || o.parcelId === f.parcelId)));
    },
    listFollowUps: async (f) => {
      const c = scopeClient(f?.clientId);
      return clone([...followUps.values()].filter((x) => (!c || x.clientId === c) && (!f?.observationId || x.observationId === f.observationId)));
    },
    setObservationStatus: (input: SetStatusInput) => run(() => {
      const a = actor();
      const o = observations.get(input.observationId);
      if (!o || o.clientId !== input.clientId) throw new DomainError('not_found', 'Observation introuvable');
      const mine = users.get(a.uid)?.clientId;
      if ((a.role === 'farmer' || a.role === 'advisor') && (mine !== o.clientId || !canFarmerSetStatus(input.status))) {
        throw new DomainError('forbidden', 'Ce statut ne peut pas être appliqué par un agriculteur');
      }
      o.status = input.status; o.updatedAt = now();
      const id = `demo-fu-${++seq + 100}`;
      followUps.set(id, { ...base, id, clientId: o.clientId, observationId: o.id, authorId: a.uid, kind: input.kind, comment: (input.comment ?? '').trim().slice(0, 1000), statusTo: input.status, origin: 'demo', createdAt: now(), updatedAt: now() });
    }),
    addFollowUp: (input: AddFollowUpInput) => run(() => {
      const a = actor();
      const o = observations.get(input.observationId);
      if (!o || o.clientId !== input.clientId) throw new DomainError('not_found', 'Observation introuvable');
      const mine = users.get(a.uid)?.clientId;
      if ((a.role === 'farmer' || a.role === 'advisor') && mine !== o.clientId) throw new DomainError('forbidden', 'Observation d\'un autre client');
      const text = input.comment.trim();
      if (!text) throw new DomainError('invalid', 'Le commentaire est vide');
      const f: FollowUp = { ...base, id: `demo-fu-${++seq + 100}`, clientId: o.clientId, observationId: o.id, authorId: a.uid, kind: input.kind, comment: text.slice(0, 1000), origin: 'demo', createdAt: now(), updatedAt: now() };
      followUps.set(f.id, f);
      return clone(f);
    }),
    getProfile: async (uid) => {
      const a = actor();
      if (a.uid !== uid && a.role !== 'super_admin' && a.role !== 'admin') throw new ApiError('forbidden', "Profil d'un autre utilisateur");
      return clone(users.get(uid) ?? null);
    },
    updateProfile: (uid, prefs: ProfilePrefs) => run(() => {
      const a = actor();
      if (a.uid !== uid) throw new DomainError('forbidden', 'Vous ne pouvez modifier que votre propre profil');
      const u = users.get(uid);
      if (!u) throw new DomainError('not_found', 'Profil introuvable');
      u.locale = prefs.locale; u.voice = prefs.voice; u.updatedAt = now();
    }),
    resolveMedia: async (path) => {
      const o = observations.get(path.replace(/^demo\//, ''));
      return o ? demoImage(o.symptom, Number(o.id.replace(/\D/g, ''))) : null;
    },
    recentAudit: async (limit) => clone(audits.slice(0, limit)),
    counts: async () => ({ parcels: parcels.size, missions: missions.size, observations: observations.size }),
  };
}
