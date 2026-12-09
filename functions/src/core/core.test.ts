// @vitest-environment node
import { initializeApp, deleteApp, getApps } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';
import { applyDroneAction, registerDrone } from './drones';
import { nextDroneState } from './droneRules';
import { DomainError } from './errors';
import { canCreateRole } from './permissions';
import { createUserAccount, setUserDisabled } from './users';
import { generateActivationSecret, hashSecret, verifySecret } from './activation';
import type { Actor } from './types';

const admin: Actor = { uid: 'adm', role: 'admin' };
const superAdmin: Actor = { uid: 'sup', role: 'super_admin' };
const tech: Actor = { uid: 'tec', role: 'technician' };

describe('règles pures du cycle de vie du drone', () => {
  const base = { status: 'in_stock' as const };
  it('associe un drone en stock', () => {
    expect(nextDroneState(base, { type: 'associate', clientId: 'c1', farmId: 'f1' }))
      .toMatchObject({ status: 'associated', clientId: 'c1', farmId: 'f1' });
  });
  it('refuse d\'associer un drone déjà associé', () => {
    expect(() => nextDroneState({ status: 'associated', clientId: 'c1', farmId: 'f1' }, { type: 'associate', clientId: 'c2', farmId: 'f2' }))
      .toThrow(DomainError);
  });
  it('désassocie puis libère le propriétaire', () => {
    expect(nextDroneState({ status: 'associated', clientId: 'c1', farmId: 'f1' }, { type: 'disassociate' }))
      .toMatchObject({ status: 'in_stock', clientId: null, farmId: null });
  });
  it('suspend avec motif obligatoire et restaure le statut précédent', () => {
    expect(() => nextDroneState(base, { type: 'suspend', reason: '  ' })).toThrow(DomainError);
    const s = nextDroneState({ status: 'associated', clientId: 'c1', farmId: 'f1' }, { type: 'suspend', reason: 'panne' });
    expect(s).toMatchObject({ status: 'suspended', clientId: 'c1', statusBeforeSuspension: 'associated' });
    expect(nextDroneState({ status: 'suspended', clientId: 'c1', farmId: 'f1', statusBeforeSuspension: 'associated' }, { type: 'reactivate' }))
      .toMatchObject({ status: 'associated', clientId: 'c1' });
  });
  it('ne retire du service qu\'un drone en stock ou suspendu', () => {
    expect(() => nextDroneState({ status: 'associated', clientId: 'c1' }, { type: 'retire' })).toThrow(DomainError);
  });
});

describe('activation', () => {
  it('vérifie le secret par empreinte et refuse tout autre', () => {
    const s = generateActivationSecret();
    expect(verifySecret(s, hashSecret(s))).toBe(true);
    expect(verifySecret(generateActivationSecret(), hashSecret(s))).toBe(false);
    expect(verifySecret('', hashSecret(s))).toBe(false);
  });
});

describe('permissions de création de compte', () => {
  it('applique la hiérarchie des rôles', () => {
    expect(canCreateRole(superAdmin, 'admin')).toBe(true);
    expect(canCreateRole(admin, 'admin')).toBe(false);
    expect(canCreateRole(admin, 'technician')).toBe(true);
    expect(canCreateRole(tech, 'farmer')).toBe(true);
    expect(canCreateRole(tech, 'technician')).toBe(false);
  });
});

// --- Tests avec l'émulateur Firestore (lancés par `npm test` via emulators:exec) ---
let db: Firestore;
beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Lancez ces tests avec `npm test` (émulateur Firestore requis).');
  const app = getApps()[0] ?? initializeApp({ projectId: 'agrilynx-functions-test' });
  db = getFirestore(app);
});
afterAll(async () => { await Promise.all(getApps().map((a) => deleteApp(a))); });

async function seedClientAndFarm(clientId: string, farmId: string, status = 'registered') {
  await db.doc(`clients/${clientId}`).set({ lastName: clientId, status });
  await db.doc(`farms/${farmId}`).set({ clientId, name: farmId });
}

async function wipe() {
  for (const c of ['drones', 'droneSecrets', 'droneSerials', 'counters', 'clients', 'farms', 'auditLogs', 'users']) {
    await db.recursiveDelete(db.collection(c));
  }
}
beforeEach(wipe);

describe('registerDrone', () => {
  it('numérote, stocke l\'empreinte seulement et refuse un numéro de série en double', async () => {
    const a = await registerDrone(db, admin, { manufacturerSerial: 'SN-1', model: 'X1' });
    const b = await registerDrone(db, admin, { manufacturerSerial: 'SN-2', model: 'X1' });
    expect(a.droneId).toBe('AGL-000001');
    expect(b.droneId).toBe('AGL-000002');
    const stored = JSON.stringify((await db.doc('drones/AGL-000001').get()).data());
    expect(stored).not.toContain(a.activationSecret);
    expect((await db.doc('droneSecrets/AGL-000001').get()).data()!.hash).toBe(hashSecret(a.activationSecret));
    await expect(registerDrone(db, admin, { manufacturerSerial: 'sn-1', model: 'X1' })).rejects.toMatchObject({ code: 'conflict' });
  });
  it('est réservé aux administrateurs', async () => {
    await expect(registerDrone(db, tech, { manufacturerSerial: 'SN-9', model: 'X1' })).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('applyDroneAction', () => {
  it('associe avec le bon secret, met à jour le client, trace l\'historique et l\'audit', async () => {
    const { droneId, activationSecret } = await registerDrone(db, admin, { manufacturerSerial: 'S1', model: 'M' });
    await seedClientAndFarm('c1', 'f1');
    await applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret });
    expect((await db.doc(`drones/${droneId}`).get()).data()).toMatchObject({ status: 'associated', clientId: 'c1', farmId: 'f1' });
    expect((await db.doc('clients/c1').get()).data()!.droneId).toBe(droneId);
    expect((await db.collection(`drones/${droneId}/history`).get()).size).toBe(2);
    const audits = (await db.collection('auditLogs').get()).docs.map((d) => d.data().action);
    expect(audits).toContain('drone.associate');
  });
  it('refuse un secret faux ou absent : l\'identité n\'est pas prouvée', async () => {
    const { droneId } = await registerDrone(db, admin, { manufacturerSerial: 'S2', model: 'M' });
    await seedClientAndFarm('c1', 'f1');
    await expect(applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret: 'AGLK-faux' }))
      .rejects.toMatchObject({ code: 'bad_activation' });
    await expect(applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' } }))
      .rejects.toMatchObject({ code: 'bad_activation' });
    expect((await db.doc(`drones/${droneId}`).get()).data()!.status).toBe('in_stock');
  });
  it('refuse une exploitation qui n\'appartient pas au client', async () => {
    const { droneId, activationSecret } = await registerDrone(db, admin, { manufacturerSerial: 'S3', model: 'M' });
    await seedClientAndFarm('c1', 'f1');
    await seedClientAndFarm('c2', 'f2');
    await expect(applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f2' }, activationSecret }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
  it('un drone ne peut pas avoir deux propriétaires : associer deux fois échoue', async () => {
    const { droneId, activationSecret } = await registerDrone(db, admin, { manufacturerSerial: 'S4', model: 'M' });
    await seedClientAndFarm('c1', 'f1');
    await seedClientAndFarm('c2', 'f2');
    await applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret });
    await expect(applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c2', farmId: 'f2' }, activationSecret }))
      .rejects.toMatchObject({ code: 'bad_state' });
    expect((await db.doc('clients/c2').get()).data()!.droneId).toBeUndefined();
  });
  it('un client ne peut pas recevoir un second drone', async () => {
    const d1 = await registerDrone(db, admin, { manufacturerSerial: 'S5', model: 'M' });
    const d2 = await registerDrone(db, admin, { manufacturerSerial: 'S6', model: 'M' });
    await seedClientAndFarm('c1', 'f1');
    await applyDroneAction(db, tech, { droneId: d1.droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret: d1.activationSecret });
    await expect(applyDroneAction(db, tech, { droneId: d2.droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret: d2.activationSecret }))
      .rejects.toMatchObject({ code: 'conflict' });
  });
  it('réaffecte atomiquement vers un autre client', async () => {
    const { droneId, activationSecret } = await registerDrone(db, admin, { manufacturerSerial: 'S7', model: 'M' });
    await seedClientAndFarm('c1', 'f1');
    await seedClientAndFarm('c2', 'f2');
    await applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret });
    await applyDroneAction(db, admin, { droneId, action: { type: 'reassign', clientId: 'c2', farmId: 'f2' }, activationSecret });
    expect((await db.doc(`drones/${droneId}`).get()).data()).toMatchObject({ clientId: 'c2', farmId: 'f2' });
    expect((await db.doc('clients/c1').get()).data()!.droneId).toBeUndefined();
    expect((await db.doc('clients/c2').get()).data()!.droneId).toBe(droneId);
  });
  it('désassocie et libère le client ; seul un admin suspend', async () => {
    const { droneId, activationSecret } = await registerDrone(db, admin, { manufacturerSerial: 'S8', model: 'M' });
    await seedClientAndFarm('c1', 'f1');
    await applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret });
    await expect(applyDroneAction(db, tech, { droneId, action: { type: 'suspend', reason: 'x' } })).rejects.toMatchObject({ code: 'forbidden' });
    await applyDroneAction(db, tech, { droneId, action: { type: 'disassociate' } });
    expect((await db.doc('clients/c1').get()).data()!.droneId).toBeUndefined();
    expect((await db.doc(`drones/${droneId}`).get()).data()!.clientId).toBeUndefined();
  });
  it('refuse un client suspendu', async () => {
    const { droneId, activationSecret } = await registerDrone(db, admin, { manufacturerSerial: 'S9', model: 'M' });
    await seedClientAndFarm('c1', 'f1', 'suspended');
    await expect(applyDroneAction(db, tech, { droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret }))
      .rejects.toMatchObject({ code: 'bad_state' });
  });
});

// Faux Auth minimal : l'émulateur Auth n'est pas nécessaire pour valider la logique métier.
function fakeAuth() {
  const users = new Map<string, { email: string; claims?: object; disabled?: boolean }>();
  let n = 0;
  const auth = {
    createUser: async ({ email }: { email: string }) => {
      if ([...users.values()].some((u) => u.email === email)) throw Object.assign(new Error('dup'), { code: 'auth/email-already-exists' });
      const uid = `u${++n}`; users.set(uid, { email }); return { uid };
    },
    setCustomUserClaims: async (uid: string, claims: object) => { users.get(uid)!.claims = claims; },
    deleteUser: async (uid: string) => { users.delete(uid); },
    updateUser: async (uid: string, p: { disabled: boolean }) => { users.get(uid)!.disabled = p.disabled; },
    revokeRefreshTokens: async () => undefined,
  };
  return { auth: auth as unknown as Auth, users };
}

describe('createUserAccount / setUserDisabled', () => {
  it('crée un technicien avec claims, profil et audit ; mot de passe non stocké', async () => {
    const { auth, users } = fakeAuth();
    const r = await createUserAccount(db, auth, admin, { email: 'Moussa@Exemple.sn', displayName: 'Moussa', role: 'technician' });
    expect(users.get(r.uid)!.claims).toEqual({ role: 'technician' });
    const profile = (await db.doc(`users/${r.uid}`).get()).data()!;
    expect(profile).toMatchObject({ role: 'technician', email: 'moussa@exemple.sn' });
    expect(JSON.stringify(profile)).not.toContain(r.temporaryPassword);
  });
  it('rattache un agriculteur à un client existant et refuse un client inconnu', async () => {
    const { auth, users } = fakeAuth();
    await db.doc('clients/c1').set({ lastName: 'Diallo' });
    const r = await createUserAccount(db, auth, tech, { email: 'f@ex.sn', displayName: 'Diallo', role: 'farmer', clientId: 'c1' });
    expect(users.get(r.uid)!.claims).toEqual({ role: 'farmer', clientId: 'c1' });
    await expect(createUserAccount(db, auth, tech, { email: 'g@ex.sn', displayName: 'G', role: 'farmer', clientId: 'zz' })).rejects.toMatchObject({ code: 'not_found' });
    await expect(createUserAccount(db, auth, tech, { email: 'h@ex.sn', displayName: 'H', role: 'farmer' })).rejects.toMatchObject({ code: 'invalid' });
  });
  it('un admin ne peut pas créer un admin ; un technicien ne crée que des agriculteurs', async () => {
    const { auth } = fakeAuth();
    await expect(createUserAccount(db, auth, admin, { email: 'a@ex.sn', displayName: 'A', role: 'admin' })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(createUserAccount(db, auth, tech, { email: 'b@ex.sn', displayName: 'B', role: 'technician' })).rejects.toMatchObject({ code: 'forbidden' });
  });
  it('refuse un e-mail en double sans laisser de profil', async () => {
    const { auth } = fakeAuth();
    await createUserAccount(db, auth, admin, { email: 'd@ex.sn', displayName: 'D', role: 'technician' });
    await expect(createUserAccount(db, auth, admin, { email: 'd@ex.sn', displayName: 'D2', role: 'technician' })).rejects.toMatchObject({ code: 'conflict' });
    expect((await db.collection('users').get()).size).toBe(1);
  });
  it('désactive un technicien, refuse l\'auto-désactivation et les rôles supérieurs', async () => {
    const { auth, users } = fakeAuth();
    const t = await createUserAccount(db, auth, admin, { email: 't@ex.sn', displayName: 'T', role: 'technician' });
    await setUserDisabled(db, auth, admin, t.uid, true);
    expect(users.get(t.uid)!.disabled).toBe(true);
    expect((await db.doc(`users/${t.uid}`).get()).data()!.disabled).toBe(true);
    await expect(setUserDisabled(db, auth, admin, 'adm', true)).rejects.toMatchObject({ code: 'invalid' });
    const a = await createUserAccount(db, auth, superAdmin, { email: 'ad@ex.sn', displayName: 'Ad', role: 'admin' });
    await expect(setUserDisabled(db, auth, admin, a.uid, true)).rejects.toMatchObject({ code: 'forbidden' });
  });
});
