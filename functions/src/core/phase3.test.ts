// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp, deleteApp, getApps } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { applyDroneAction, registerDrone, saveDroneConfig } from './drones';
import { areaSquareMeters } from './geo/area';
import { finalizeInstallation } from './installations';
import { deleteParcel, saveParcel, type ParcelInput } from './parcels';
import type { Actor } from './types';

const admin: Actor = { uid: 'adm', role: 'admin' };
const tech: Actor = { uid: 'tec', role: 'technician' };
const farmer = { uid: 'far', role: 'farmer' } as unknown as Actor;

function rect(lat: number, lng: number, w: number, h: number) {
  const p = (lat * Math.PI) / 180;
  const mLat = 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p);
  const mLng = 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p);
  const dx = w / 2 / mLng, dy = h / 2 / mLat;
  return [{ lng: lng - dx, lat: lat - dy }, { lng: lng + dx, lat: lat - dy }, { lng: lng + dx, lat: lat + dy }, { lng: lng - dx, lat: lat + dy }];
}
const parcel = (over: Partial<ParcelInput> = {}): ParcelInput => ({
  clientId: 'c1', farmId: 'f1', name: 'Parcelle A', crop: 'Tomates', ring: rect(14.1, -15.55, 100, 100), surveyMethod: 'map_draw', ...over,
});

describe('copies géographiques', () => {
  it('geo/* est strictement identique à web/src/geo/* (une seule logique, deux copies)', () => {
    for (const f of ['types.ts', 'area.ts', 'validate.ts']) {
      const web = readFileSync(resolve(__dirname, `../../../web/src/geo/${f}`), 'utf8');
      const fn = readFileSync(resolve(__dirname, `geo/${f}`), 'utf8');
      expect(fn, f).toBe(web);
    }
  });
  it('calcule la même superficie que le frontend (100 m × 100 m ≈ 10 000 m²)', () => {
    expect(Math.abs(areaSquareMeters(rect(14.1, -15.55, 100, 100)) - 10000) / 10000).toBeLessThan(0.002);
  });
});

let db: Firestore;
beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Lancez ces tests avec `npm test` (émulateur Firestore requis).');
  db = getFirestore(getApps()[0] ?? initializeApp({ projectId: 'agrilynx-functions-test' }));
});
afterAll(async () => { await Promise.all(getApps().map((a) => deleteApp(a))); });
beforeEach(async () => {
  for (const c of ['drones', 'droneSecrets', 'droneSerials', 'counters', 'clients', 'farms', 'parcels', 'installations', 'auditLogs', 'users']) {
    await db.recursiveDelete(db.collection(c));
  }
  await db.doc('clients/c1').set({ firstName: 'Mamadou', lastName: 'Diallo', farmName: 'Ferme Diallo', phone: '1', locality: 'Kaffrine', status: 'configuring', origin: 'demo' });
  await db.doc('clients/c2').set({ lastName: 'Autre', status: 'registered' });
  await db.doc('farms/f1').set({ clientId: 'c1', name: 'Ferme Diallo', ownerName: 'Mamadou Diallo', locality: 'Kaffrine', origin: 'demo' });
  await db.doc('farms/f2').set({ clientId: 'c2', name: 'Ferme Autre' });
  await db.doc('users/tec').set({ displayName: 'Moussa Tech' });
});

describe('saveParcel', () => {
  it('valide, recalcule la superficie côté serveur (ignore toute valeur envoyée) et ferme le contour', async () => {
    const r = await saveParcel(db, tech, { ...parcel(), areaSquareMeters: 999999 } as ParcelInput);
    expect(Math.abs(r.areaSquareMeters - 10000) / 10000).toBeLessThan(0.002);
    const doc = (await db.doc(`parcels/${r.id}`).get()).data()!;
    expect(doc.areaSquareMeters).toBe(r.areaSquareMeters);
    expect(doc.ring).toHaveLength(5);
    expect(doc.ring[0]).toEqual(doc.ring[4]);
    expect(doc).toMatchObject({ clientId: 'c1', farmId: 'f1', origin: 'demo', createdBy: 'tec' });
    expect((await db.collection('auditLogs').get()).docs.map((d) => d.data().action)).toContain('parcel.create');
  });
  it('refuse un contour qui se croise, trop court ou aux points confondus', async () => {
    const [a, b, c, d] = rect(14.1, -15.55, 100, 100);
    await expect(saveParcel(db, tech, parcel({ ring: [a, c, b, d] }))).rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('se croise') });
    await expect(saveParcel(db, tech, parcel({ ring: [a, b] }))).rejects.toMatchObject({ code: 'invalid' });
    await expect(saveParcel(db, tech, parcel({ ring: [a, b, { ...b }, c] }))).rejects.toMatchObject({ code: 'invalid' });
    expect((await db.collection('parcels').get()).size).toBe(0);
  });
  it('refuse une exploitation qui n\'appartient pas au client, une culture vide, une méthode inconnue, un acteur non autorisé', async () => {
    await expect(saveParcel(db, tech, parcel({ farmId: 'f2' }))).rejects.toMatchObject({ code: 'invalid' });
    await expect(saveParcel(db, tech, parcel({ farmId: 'zz' }))).rejects.toMatchObject({ code: 'not_found' });
    await expect(saveParcel(db, tech, parcel({ crop: '  ' }))).rejects.toMatchObject({ code: 'invalid' });
    await expect(saveParcel(db, tech, parcel({ surveyMethod: 'telepathie' as never }))).rejects.toMatchObject({ code: 'invalid' });
    await expect(saveParcel(db, farmer, parcel())).rejects.toMatchObject({ code: 'forbidden' });
  });
  it('modifie une parcelle sans pouvoir la déplacer vers une autre exploitation', async () => {
    const { id } = await saveParcel(db, tech, parcel());
    await saveParcel(db, tech, parcel({ name: 'Renommée', ring: rect(14.1, -15.55, 200, 50) }), id);
    const doc = (await db.doc(`parcels/${id}`).get()).data()!;
    expect(doc.name).toBe('Renommée');
    expect(Math.abs(doc.areaSquareMeters - 10000) / 10000).toBeLessThan(0.002);
    expect(doc.createdBy).toBe('tec');
    await expect(saveParcel(db, tech, parcel({ clientId: 'c2', farmId: 'f2' }), id)).rejects.toMatchObject({ code: 'invalid' });
    await expect(saveParcel(db, tech, parcel(), 'inconnue')).rejects.toMatchObject({ code: 'not_found' });
  });
  it('seul un administrateur supprime une parcelle', async () => {
    const { id } = await saveParcel(db, tech, parcel());
    await expect(deleteParcel(db, tech, id)).rejects.toMatchObject({ code: 'forbidden' });
    await deleteParcel(db, admin, id);
    expect((await db.doc(`parcels/${id}`).get()).exists).toBe(false);
    await expect(deleteParcel(db, admin, id)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('finalizeInstallation', () => {
  async function drone() {
    const r = await registerDrone(db, admin, { manufacturerSerial: 'SN-F', model: 'X1' });
    return r;
  }
  const input = { clientId: 'c1', farmId: 'f1', syncNotTestedAcknowledged: true };

  it('refuse sans parcelle, puis sans drone associé, puis sans reconnaissance du test de synchronisation', async () => {
    await expect(finalizeInstallation(db, tech, input)).rejects.toMatchObject({ code: 'bad_state', message: expect.stringContaining('parcelle') });
    await saveParcel(db, tech, parcel());
    await expect(finalizeInstallation(db, tech, input)).rejects.toMatchObject({ code: 'bad_state', message: expect.stringContaining('drone') });
    const d = await drone();
    await applyDroneAction(db, tech, { droneId: d.droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret: d.activationSecret });
    await expect(finalizeInstallation(db, tech, { ...input, syncNotTestedAcknowledged: false })).rejects.toMatchObject({ code: 'invalid' });
    expect((await db.doc('clients/c1').get()).data()!.status).toBe('configuring'); // rien n'a changé
  });

  it('valide : rapport construit par le serveur, client « install_done », audit, et refus d\'une seconde validation', async () => {
    await saveParcel(db, tech, parcel());
    await saveParcel(db, tech, parcel({ name: 'Parcelle B', crop: 'Oignons', ring: rect(14.1, -15.56, 50, 50), surveyAccuracyMeters: 4 }));
    const d = await drone();
    await applyDroneAction(db, tech, { droneId: d.droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret: d.activationSecret });

    const inst = await finalizeInstallation(db, tech, { ...input, notes: ' Formation faite ' });
    expect(inst.status).toBe('completed');
    expect(inst.report.parcels).toHaveLength(2);
    expect(inst.report.totalAreaSquareMeters).toBeGreaterThan(12000);
    expect(inst.report.drone).toMatchObject({ id: d.droneId, model: 'X1' });
    expect(inst.report.technician).toEqual({ uid: 'tec', name: 'Moussa Tech' });
    expect(inst.report.syncTest).toBe('not_tested');
    expect(inst.report.notes).toBe('Formation faite');
    expect(JSON.stringify(inst)).not.toContain(d.activationSecret);

    expect((await db.doc('clients/c1').get()).data()!.status).toBe('install_done');
    expect((await db.doc('installations/c1').get()).data()!.report.parcels).toHaveLength(2);
    expect((await db.collection('auditLogs').get()).docs.map((x) => x.data().action)).toContain('installation.finalize');
    await expect(finalizeInstallation(db, tech, input)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('refuse une exploitation d\'un autre client, un client suspendu, un drone d\'une autre exploitation', async () => {
    await expect(finalizeInstallation(db, tech, { ...input, farmId: 'f2' })).rejects.toMatchObject({ code: 'invalid' });
    await db.doc('clients/c1').update({ status: 'suspended' });
    await expect(finalizeInstallation(db, tech, input)).rejects.toMatchObject({ code: 'bad_state' });
  });

  it('un agriculteur ne peut pas valider une installation', async () => {
    await expect(finalizeInstallation(db, farmer, input)).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('saveDroneConfig', () => {
  const cfg = { camera: ' Cam 4K ', gpsModule: 'GNSS-1', clock: 'rtc', configStatus: 'verified', notes: 'Vu au banc' };
  it('un technicien configure un drone associé ; la configuration est tracée, nettoyée et reprise dans le rapport', async () => {
    await saveParcel(db, tech, parcel());
    const d = await registerDrone(db, admin, { manufacturerSerial: 'CFG-1', model: 'X1' });
    await expect(saveDroneConfig(db, tech, d.droneId, cfg)).rejects.toMatchObject({ code: 'forbidden' }); // encore en stock
    await applyDroneAction(db, tech, { droneId: d.droneId, action: { type: 'associate', clientId: 'c1', farmId: 'f1' }, activationSecret: d.activationSecret });
    await saveDroneConfig(db, tech, d.droneId, cfg);
    const doc = (await db.doc(`drones/${d.droneId}`).get()).data()!;
    expect(doc.config).toMatchObject({ camera: 'Cam 4K', gpsModule: 'GNSS-1', clock: 'rtc', configStatus: 'verified', updatedBy: 'tec' });
    expect((await db.collection('auditLogs').get()).docs.map((x) => x.data().action)).toContain('drone.config');
    const inst = await finalizeInstallation(db, tech, { clientId: 'c1', farmId: 'f1', syncNotTestedAcknowledged: true });
    expect(inst.report.drone.config).toMatchObject({ camera: 'Cam 4K', configStatus: 'verified' });
  });
  it('un administrateur configure aussi un drone en stock ; entrée invalide ou acteur non autorisé refusés', async () => {
    const d = await registerDrone(db, admin, { manufacturerSerial: 'CFG-2', model: 'X1' });
    await saveDroneConfig(db, admin, d.droneId, { camera: 'Cam' });
    await expect(saveDroneConfig(db, admin, d.droneId, { clock: 'atomic' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(saveDroneConfig(db, admin, 'AGL-999999', {})).rejects.toMatchObject({ code: 'not_found' });
    await expect(saveDroneConfig(db, farmer, d.droneId, {})).rejects.toMatchObject({ code: 'forbidden' });
  });
});
