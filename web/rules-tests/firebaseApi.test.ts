// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { createFirebaseAdminApi, mapFirebaseError, type CallFn } from '../src/data/firebaseApi';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'agrilynx-api-test',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/t1'), { id: 't1', role: 'technician', displayName: 'Tech' });
    await setDoc(doc(db, 'auditLogs/a1'), { at: '2026-01-02T00:00:00.000Z', action: 'user.create', target: { type: 'user', id: 't1' } });
    await setDoc(doc(db, 'auditLogs/a2'), { at: '2026-01-03T00:00:00.000Z', action: 'drone.register', target: { type: 'drone', id: 'AGL-1' } });
    await setDoc(doc(db, 'drones/AGL-1/history/h1'), { at: '2026-01-01T00:00:00.000Z', action: 'registered', to: { status: 'in_stock' } });
    await setDoc(doc(db, 'drones/AGL-1'), { id: 'AGL-1', agrilynxId: 'AGL-1', status: 'in_stock', model: 'M', manufacturerSerial: 'S' });
    await setDoc(doc(db, 'parcels/p1'), { id: 'p1', clientId: 'c', farmId: 'f', name: 'A' });
    await setDoc(doc(db, 'parcels/p2'), { id: 'p2', clientId: 'other', farmId: 'f2', name: 'B' });
    await setDoc(doc(db, 'users/u1'), { id: 'u1', role: 'farmer', clientId: 'c', locale: 'fr', voice: 'off' });
    await setDoc(doc(db, 'missions/m1'), { id: 'm1', clientId: 'c', status: 'completed', startedAt: '2026-06-01T00:00:00.000Z' });
    await setDoc(doc(db, 'missions/m2'), { id: 'm2', clientId: 'other', status: 'completed', startedAt: '2026-06-01T00:00:00.000Z' });
    await setDoc(doc(db, 'observations/o1'), { id: 'o1', clientId: 'c', missionId: 'm1', parcelId: 'p1', status: 'new' });
    await setDoc(doc(db, 'observations/o2'), { id: 'o2', clientId: 'other', missionId: 'm2', parcelId: 'p2', status: 'new' });
    await setDoc(doc(db, 'installations/c'), { clientId: 'c', status: 'completed' });
  });
});

const calls: Array<{ name: string; data: unknown }> = [];
const fakeCall: CallFn = async <T,>(name: string, data: unknown) => {
  calls.push({ name, data });
  if (name === 'registerDroneFn') return { droneId: 'AGL-1', activationSecret: 'AGLK-xyz' } as T;
  return undefined as T;
};
const apiFor = (role: string, extra: object = {}) =>
  createFirebaseAdminApi({
    db: env.authenticatedContext('u1', { role, ...extra }).firestore(), call: fakeCall, authorUid: () => 'u1',
    mediaUrl: async (path) => { if (path.includes('absent')) throw new Error('not found'); return `https://stockage.exemple/${path}`; },
  });

describe('API de production (Firestore + règles réelles)', () => {
  it('un technicien crée un client (sans valeurs undefined), le relit et le modifie', async () => {
    const api = apiFor('technician');
    const c = await api.saveClient({ firstName: 'A', lastName: 'Diallo', farmName: 'F', phone: '1', locality: 'L', status: 'registered', technicianId: undefined });
    expect(c.id).toBeTruthy();
    const all = await api.listClients();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ lastName: 'Diallo', origin: 'production' });
    await api.saveClient({ firstName: 'A', lastName: 'Diallo', farmName: 'F', phone: '1', locality: 'L', status: 'active' }, c.id);
    expect((await api.listClients())[0].status).toBe('active');
  });

  it('crée une exploitation rattachée à un client', async () => {
    const api = apiFor('technician');
    const f = await api.saveFarm({ clientId: 'c1', name: 'Ferme', ownerName: 'X', locality: 'L' });
    expect((await api.listFarms())[0]).toMatchObject({ id: f.id, clientId: 'c1', origin: 'production' });
  });

  it('un agriculteur ne peut pas lister tous les clients : erreur « forbidden » compréhensible', async () => {
    const api = apiFor('farmer', { clientId: 'c1' });
    await expect(api.listClients()).rejects.toMatchObject({ code: 'forbidden' });
    await expect(api.saveClient({ firstName: '', lastName: 'x', farmName: 'x', phone: '', locality: '', status: 'registered' })).rejects.toMatchObject({ code: 'forbidden' });
  });

  it("lit l\'audit récent (plus récent d\'abord), l\'historique, les utilisateurs et les compteurs", async () => {
    const api = apiFor('admin');
    const audit = await api.recentAudit(5);
    expect(audit.map((a) => a.action)).toEqual(['drone.register', 'user.create']);
    expect(await api.droneHistory('AGL-1')).toHaveLength(1);
    expect((await api.listUsers())[0].id).toBe('t1');
    expect(await api.counts()).toEqual({ parcels: 2, missions: 2, observations: 2 });
  });

  it("un technicien ne lit pas l\'audit", async () => {
    await expect(apiFor('technician').recentAudit(5)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('les opérations sensibles passent par les Cloud Functions', async () => {
    calls.length = 0;
    const api = apiFor('admin');
    const r = await api.registerDrone({ manufacturerSerial: 'S', model: 'M' });
    expect(r).toMatchObject({ activationSecret: 'AGLK-xyz', drone: { id: 'AGL-1' } });
    await api.droneAction('AGL-1', { type: 'disassociate' });
    await api.createUser({ email: 'a@b.sn', displayName: 'A', role: 'technician' });
    await api.setUserDisabled('t1', true);
    expect(calls.map((c) => c.name)).toEqual(['registerDroneFn', 'droneActionFn', 'createUser', 'setUserDisabledFn']);
  });
});

describe('parcelles et installations (production)', () => {
  it('un agriculteur lit ses parcelles avec le filtre clientId, pas celles des autres, pas sans filtre', async () => {
    const api = apiFor('farmer', { clientId: 'c' });
    expect((await api.listParcels({ clientId: 'c' })).map((p) => p.id)).toEqual(['p1']);
    await expect(api.listParcels({ clientId: 'other' })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(api.listParcels()).rejects.toMatchObject({ code: 'forbidden' });
  });
  it('le personnel liste par exploitation ; les écritures de parcelles passent par les fonctions', async () => {
    calls.length = 0;
    const api = apiFor('technician');
    expect((await api.listParcels({ farmId: 'f2' })).map((p) => p.id)).toEqual(['p2']);
    await api.saveParcel({ clientId: 'c', farmId: 'f', name: 'N', crop: 'C', ring: [], surveyMethod: 'map_draw' }, 'p1');
    await api.deleteParcel('p1');
    await api.finalizeInstallation({ clientId: 'c', farmId: 'f', syncNotTestedAcknowledged: true });
    expect(calls.map((c) => c.name)).toEqual(['saveParcelFn', 'deleteParcelFn', 'finalizeInstallationFn']);
    expect(calls[0].data).toMatchObject({ id: 'p1', parcel: { name: 'N' } });
  });
  it("lit le rapport d'installation (personnel) ; null si absent ; refusé à l'agriculteur", async () => {
    expect((await apiFor('technician').getInstallation('c'))?.status).toBe('completed');
    expect(await apiFor('technician').getInstallation('inconnu')).toBeNull();
    await expect(apiFor('farmer', { clientId: 'c' }).getInstallation('c')).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('espace agriculteur (production)', () => {
  const farmer = () => apiFor('farmer', { clientId: 'c' });
  it('lit ses missions et observations avec le filtre clientId, jamais celles des autres', async () => {
    expect((await farmer().listMissions({ clientId: 'c' })).map((m) => m.id)).toEqual(['m1']);
    expect((await farmer().listObservations({ clientId: 'c', parcelId: 'p1' })).map((o) => o.id)).toEqual(['o1']);
    await expect(farmer().listMissions({ clientId: 'other' })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(farmer().listObservations()).rejects.toMatchObject({ code: 'forbidden' });
  });
  it('change le statut ET crée la trace de suivi ensemble ; « vérifiée » est refusé sans rien écrire', async () => {
    const api = farmer();
    await api.setObservationStatus({ observationId: 'o1', clientId: 'c', status: 'monitoring', kind: 'status_change' });
    expect((await api.listObservations({ clientId: 'c' }))[0].status).toBe('monitoring');
    const fus = await api.listFollowUps({ clientId: 'c', observationId: 'o1' });
    expect(fus).toHaveLength(1);
    expect(fus[0]).toMatchObject({ kind: 'status_change', statusTo: 'monitoring', authorId: 'u1' });

    await expect(api.setObservationStatus({ observationId: 'o1', clientId: 'c', status: 'verified', kind: 'status_change' })).rejects.toMatchObject({ code: 'forbidden' });
    expect((await api.listFollowUps({ clientId: 'c', observationId: 'o1' }))).toHaveLength(1); // le lot est annulé en entier
    expect((await api.listObservations({ clientId: 'c' }))[0].status).toBe('monitoring');
  });
  it('signale une erreur de détection (statut + commentaire) et ajoute une intervention', async () => {
    const api = farmer();
    await api.setObservationStatus({ observationId: 'o1', clientId: 'c', status: 'unconfirmed', kind: 'error_report', comment: 'Rien ici' });
    const fu = await api.addFollowUp({ clientId: 'c', observationId: 'o1', kind: 'intervention', comment: 'Arrosage' });
    expect(fu.kind).toBe('intervention');
    const all = await api.listFollowUps({ clientId: 'c', observationId: 'o1' });
    expect(all.map((f) => f.kind).sort()).toEqual(['error_report', 'intervention']);
    await expect(api.addFollowUp({ clientId: 'c', observationId: 'o1', kind: 'comment', comment: '   ' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(api.addFollowUp({ clientId: 'other', observationId: 'o2', kind: 'comment', comment: 'x' })).rejects.toMatchObject({ code: 'forbidden' });
  });
  it('met à jour son profil (langue, voix) ; valeur invalide refusée', async () => {
    await farmer().updateProfile('u1', { locale: 'en', voice: 'recorded_audio' });
    expect(await farmer().getProfile('u1')).toMatchObject({ locale: 'en', voice: 'recorded_audio' });
    await expect(farmer().updateProfile('u1', { locale: 'xx' as never, voice: 'off' })).rejects.toMatchObject({ code: 'forbidden' });
  });
  it('résout les images ; une image absente donne null (jamais une erreur)', async () => {
    expect(await farmer().resolveMedia('missions/c/m1/o1.jpg')).toBe('https://stockage.exemple/missions/c/m1/o1.jpg');
    expect(await farmer().resolveMedia('missions/c/absent.jpg')).toBeNull();
  });
});

describe('mapFirebaseError', () => {
  it('lit le code métier dans details.code, sinon le code Firebase', () => {
    expect(mapFirebaseError({ code: 'functions/failed-precondition', details: { code: 'bad_state' }, message: 'm' }).code).toBe('bad_state');
    expect(mapFirebaseError({ code: 'functions/permission-denied' }).code).toBe('forbidden');
    expect(mapFirebaseError({ code: 'unavailable' }).code).toBe('network');
    expect(mapFirebaseError(new Error('boom')).code).toBe('unknown');
  });
});
