import { createDemoApi } from './demoApi';
import type { Actor } from '../domain/permissions';
import type { AdminApi } from './types';

const admin: Actor = { uid: 'adm', role: 'admin' };
const superAdmin: Actor = { uid: 'sup', role: 'super_admin' };
const tech: Actor = { uid: 'tec', role: 'technician' };

function setup(actor: Actor = admin): { api: AdminApi; as: (a: Actor) => void } {
  let current = actor;
  return { api: createDemoApi(() => current), as: (a) => { current = a; } };
}

// Mêmes scénarios que functions/src/core/core.test.ts : la démo doit refléter les règles du serveur.
describe('API de démonstration — drones', () => {
  it('enregistre, numérote et refuse un numéro de série en double', async () => {
    const { api } = setup();
    const r = await api.registerDrone({ manufacturerSerial: 'NEW-1', model: 'M' });
    expect(r.drone.origin).toBe('demo');
    expect(r.activationSecret).toMatch(/^AGLK-DEMO-/);
    await expect(api.registerDrone({ manufacturerSerial: 'new-1', model: 'M' })).rejects.toMatchObject({ code: 'conflict' });
  });

  it('associe avec le bon secret seulement', async () => {
    const { api, as } = setup();
    const r = await api.registerDrone({ manufacturerSerial: 'NEW-2', model: 'M' });
    as(tech);
    const action = { type: 'associate' as const, clientId: 'demo-client-2', farmId: 'demo-farm-2' };
    await expect(api.droneAction(r.drone.id, action, 'AGLK-faux')).rejects.toMatchObject({ code: 'bad_activation' });
    await expect(api.droneAction(r.drone.id, action)).rejects.toMatchObject({ code: 'bad_activation' });
    await api.droneAction(r.drone.id, action, r.activationSecret);
    expect((await api.listDrones()).find((d) => d.id === r.drone.id)).toMatchObject({ status: 'associated', clientId: 'demo-client-2' });
    expect((await api.listClients()).find((c) => c.id === 'demo-client-2')!.droneId).toBe(r.drone.id);
  });

  it('refuse un second drone pour un client et une exploitation d\'un autre client', async () => {
    const { api } = setup();
    const r = await api.registerDrone({ manufacturerSerial: 'NEW-3', model: 'M' });
    await expect(api.droneAction(r.drone.id, { type: 'associate', clientId: 'demo-client-1', farmId: 'demo-farm-1' }, r.activationSecret))
      .rejects.toMatchObject({ code: 'conflict' }); // demo-client-1 a déjà AGL-000001
    await expect(api.droneAction(r.drone.id, { type: 'associate', clientId: 'demo-client-2', farmId: 'demo-farm-1' }, r.activationSecret))
      .rejects.toMatchObject({ code: 'invalid' });
  });

  it('réaffecte, désassocie, et seul un admin suspend', async () => {
    const { api, as } = setup();
    // AGL-000001 appartient à demo-client-1 ; secret de démo connu : AGLK-DEMO-0001
    await api.droneAction('AGL-000001', { type: 'reassign', clientId: 'demo-client-2', farmId: 'demo-farm-2' }, 'AGLK-DEMO-0001');
    const clients = await api.listClients();
    expect(clients.find((c) => c.id === 'demo-client-1')!.droneId).toBeUndefined();
    expect(clients.find((c) => c.id === 'demo-client-2')!.droneId).toBe('AGL-000001');
    as(tech);
    await expect(api.droneAction('AGL-000001', { type: 'suspend', reason: 'x' })).rejects.toMatchObject({ code: 'forbidden' });
    await api.droneAction('AGL-000001', { type: 'disassociate' });
    expect((await api.listClients()).find((c) => c.id === 'demo-client-2')!.droneId).toBeUndefined();
    const h = await api.droneHistory('AGL-000001');
    expect(h[0].action).toBe('disassociate'); // le plus récent d'abord
  });

  it('un technicien ne peut pas enregistrer un drone', async () => {
    const { api } = setup(tech);
    await expect(api.registerDrone({ manufacturerSerial: 'X', model: 'M' })).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('API de démonstration — comptes', () => {
  it('applique la hiérarchie des rôles et refuse les doublons', async () => {
    const { api, as } = setup(admin);
    await expect(api.createUser({ email: 'a@ex.sn', displayName: 'A', role: 'admin' })).rejects.toMatchObject({ code: 'forbidden' });
    const t = await api.createUser({ email: 'T@ex.sn', displayName: 'T', role: 'technician' });
    expect(t.temporaryPassword).toContain('fictif');
    await expect(api.createUser({ email: 't@ex.sn', displayName: 'T2', role: 'technician' })).rejects.toMatchObject({ code: 'conflict' });
    as(superAdmin);
    await api.createUser({ email: 'a@ex.sn', displayName: 'A', role: 'admin' });
    as(tech);
    await expect(api.createUser({ email: 'z@ex.sn', displayName: 'Z', role: 'technician' })).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('exige un client pour un agriculteur et refuse un client inconnu', async () => {
    const { api } = setup(tech);
    await expect(api.createUser({ email: 'f@ex.sn', displayName: 'F', role: 'farmer' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(api.createUser({ email: 'f@ex.sn', displayName: 'F', role: 'farmer', clientId: 'zz' })).rejects.toMatchObject({ code: 'not_found' });
    await api.createUser({ email: 'f@ex.sn', displayName: 'F', role: 'farmer', clientId: 'demo-client-3' });
  });

  it('désactive un compte, pas le sien, pas un rôle supérieur', async () => {
    const { api } = setup(admin);
    await api.setUserDisabled('demo-tech', true);
    expect((await api.listUsers()).find((u) => u.id === 'demo-tech')!.disabled).toBe(true);
    await expect(api.setUserDisabled('adm', true)).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('API de démonstration — clients et exploitations', () => {
  it('crée et modifie un client ; refuse un client sans nom', async () => {
    const { api } = setup();
    const base = { firstName: 'A', lastName: 'B', farmName: 'F', phone: '1', locality: 'L', status: 'prospect' as const };
    const c = await api.saveClient(base);
    await api.saveClient({ ...base, status: 'active' }, c.id);
    expect((await api.listClients()).find((x) => x.id === c.id)!.status).toBe('active');
    await expect(api.saveClient({ ...base, lastName: ' ' })).rejects.toMatchObject({ code: 'invalid' });
  });
  it('refuse une exploitation pour un client inconnu', async () => {
    const { api } = setup();
    await expect(api.saveFarm({ clientId: 'zz', name: 'F', ownerName: '', locality: '' })).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('API de démonstration — espace agriculteur', () => {
  const farmer: Actor = { uid: 'demo-farmer', role: 'farmer' };
  it('un agriculteur lit son exploitation seulement et doit la nommer (comme les règles Firestore)', async () => {
    const { api } = setup(farmer);
    expect((await api.listObservations({ clientId: 'demo-client-1' })).length).toBe(6);
    expect((await api.listMissions({ clientId: 'demo-client-1' })).length).toBe(4);
    await expect(api.listObservations()).rejects.toMatchObject({ code: 'forbidden' });
    await expect(api.listMissions({ clientId: 'demo-client-2' })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(api.listFollowUps({ clientId: 'demo-client-2' })).rejects.toMatchObject({ code: 'forbidden' });
  });
  it('change le statut avec une trace de suivi ; « vérifiée » et « nouvelle » sont refusés', async () => {
    const { api } = setup(farmer);
    await api.setObservationStatus({ observationId: 'demo-obs-3', clientId: 'demo-client-1', status: 'monitoring', kind: 'status_change' });
    expect((await api.listObservations({ clientId: 'demo-client-1', parcelId: 'demo-parcel-1' })).find((o) => o.id === 'demo-obs-3')!.status).toBe('monitoring');
    expect((await api.listFollowUps({ clientId: 'demo-client-1', observationId: 'demo-obs-3' })).map((f) => f.statusTo)).toEqual(['monitoring']);
    for (const status of ['verified', 'new'] as const) {
      await expect(api.setObservationStatus({ observationId: 'demo-obs-3', clientId: 'demo-client-1', status, kind: 'status_change' })).rejects.toMatchObject({ code: 'forbidden' });
    }
  });
  it("un commentaire vide est refusé ; l'observation d'un autre client est introuvable", async () => {
    const { api } = setup(farmer);
    await expect(api.addFollowUp({ clientId: 'demo-client-1', observationId: 'demo-obs-3', kind: 'comment', comment: '  ' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(api.addFollowUp({ clientId: 'demo-client-2', observationId: 'demo-obs-3', kind: 'comment', comment: 'x' })).rejects.toMatchObject({ code: 'not_found' });
  });
  it("profil : on ne modifie que le sien ; une image d'observation de démo est une vraie image de référence", async () => {
    const { api } = setup(farmer);
    await api.updateProfile('demo-farmer', { locale: 'en', voice: 'off' });
    expect(await api.getProfile('demo-farmer')).toMatchObject({ locale: 'en', voice: 'off' });
    await expect(api.updateProfile('demo-tech', { locale: 'en', voice: 'off' })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(api.getProfile('demo-tech')).rejects.toMatchObject({ code: 'forbidden' });
    const img = (await api.resolveMedia('demo/demo-obs-3'))!;
    expect(img).toMatch(/\/ia\/alternaria\/\d\.webp$/); // « taches sur les feuilles » → image d'Alternaria
    expect(await api.resolveMedia('demo/inconnue')).toBeNull();
  });
});
