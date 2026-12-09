// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'agrilynx-rules-test',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8') },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'parcels/p1'), { clientId: 'A', name: 'Parcelle A' });
    await setDoc(doc(db, 'parcels/p2'), { clientId: 'B', name: 'Parcelle B' });
    await setDoc(doc(db, 'observations/o1'), { clientId: 'A', status: 'new', symptom: 'jaunissement' });
    await setDoc(doc(db, 'drones/d1'), { clientId: 'A', agrilynxId: 'AGL-1', manufacturerSerial: 'S1' });
    await setDoc(doc(db, 'drones/d2'), { clientId: 'B', agrilynxId: 'AGL-2', manufacturerSerial: 'S2' });
    await setDoc(doc(db, 'clients/A'), { lastName: 'Diallo' });
    await setDoc(doc(db, 'clients/B'), { lastName: 'Ndiaye' });
    await setDoc(doc(db, 'users/uA'), { role: 'farmer', clientId: 'A', locale: 'fr', voice: 'off' });
    await setDoc(doc(db, 'observations/o2'), { clientId: 'B', status: 'new', symptom: 'wilting' });
    await setDoc(doc(db, 'followups/f1'), { clientId: 'A', observationId: 'o1', authorId: 'uA', kind: 'comment', comment: 'x' });
    await setDoc(doc(db, 'auditLogs/l1'), { action: 'x' });
    await setDoc(doc(db, 'installations/A'), { status: 'completed' });
    await setDoc(doc(db, 'droneSecrets/d1'), { hash: 'h' });
    await setDoc(doc(db, 'counters/drones'), { value: 1 });
    await setDoc(doc(db, 'drones/d1/history/h1'), { action: 'registered' });
  });
});

const farmerA = () => env.authenticatedContext('uA', { role: 'farmer', clientId: 'A' }).firestore();
const tech = () => env.authenticatedContext('t1', { role: 'technician' }).firestore();
const admin = () => env.authenticatedContext('a1', { role: 'admin' }).firestore();
const superAdmin = () => env.authenticatedContext('s1', { role: 'super_admin' }).firestore();
const noRole = () => env.authenticatedContext('x1').firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('isolation entre clients', () => {
  it("un agriculteur lit ses parcelles, pas celles d\'un autre client", async () => {
    await assertSucceeds(getDoc(doc(farmerA(), 'parcels/p1')));
    await assertFails(getDoc(doc(farmerA(), 'parcels/p2')));
  });
  it('un agriculteur ne lit que son propre client et son propre drone', async () => {
    await assertSucceeds(getDoc(doc(farmerA(), 'clients/A')));
    await assertFails(getDoc(doc(farmerA(), 'clients/B')));
    await assertSucceeds(getDoc(doc(farmerA(), 'drones/d1')));
    await assertFails(getDoc(doc(farmerA(), 'drones/d2')));
  });
  it("un agriculteur sans clientId dans son jeton n\'accède à rien", async () => {
    const db = env.authenticatedContext('uZ', { role: 'farmer' }).firestore();
    await assertFails(getDoc(doc(db, 'parcels/p1')));
  });
  it("un utilisateur sans rôle et un anonyme n\'accèdent à rien", async () => {
    await assertFails(getDoc(doc(noRole(), 'parcels/p1')));
    await assertFails(getDoc(doc(anon(), 'parcels/p1')));
  });
});

describe('droits de l\'agriculteur', () => {
  it("ne peut pas modifier les limites d\'une parcelle", async () => {
    await assertFails(updateDoc(doc(farmerA(), 'parcels/p1'), { name: 'piraté' }));
    await assertFails(setDoc(doc(farmerA(), 'parcels/p9'), { clientId: 'A' }));
  });
  it("peut changer le statut d\'une observation, pas son contenu", async () => {
    await assertSucceeds(updateDoc(doc(farmerA(), 'observations/o1'), { status: 'monitoring' }));
    await assertFails(updateDoc(doc(farmerA(), 'observations/o1'), { symptom: 'autre' }));
  });
  it("ne peut pas s\'attribuer un rôle ni changer de client", async () => {
    await assertFails(updateDoc(doc(farmerA(), 'users/uA'), { role: 'admin' }));
    await assertFails(updateDoc(doc(farmerA(), 'users/uA'), { clientId: 'B' }));
    await assertSucceeds(updateDoc(doc(farmerA(), 'users/uA'), { locale: 'en' }));
  });
  it("ne lit pas le journal d\'audit", async () => {
    await assertFails(getDoc(doc(farmerA(), 'auditLogs/l1')));
  });
});

describe('personnel', () => {
  it('le technicien configure les clients mais ne supprime pas', async () => {
    await assertSucceeds(updateDoc(doc(tech(), 'clients/A'), { lastName: 'Diallo2' }));
    await assertFails(deleteDoc(doc(tech(), 'parcels/p1')));
    await assertFails(deleteDoc(doc(tech(), 'clients/A')));
  });
  it('personne ne modifie un drone depuis un client (Cloud Functions uniquement)', async () => {
    await assertFails(updateDoc(doc(tech(), 'drones/d1'), { firmwareVersion: '1.2' }));
    await assertFails(updateDoc(doc(admin(), 'drones/d1'), { clientId: 'B' }));
    await assertFails(setDoc(doc(superAdmin(), 'drones/d9'), { clientId: 'A' }));
  });
  it("les secrets d\'activation et compteurs sont inaccessibles, même au super administrateur", async () => {
    await assertFails(getDoc(doc(superAdmin(), 'droneSecrets/d1')));
    await assertFails(getDoc(doc(superAdmin(), 'counters/drones')));
  });
  it("l\'historique d\'un drone est lisible par le personnel seulement", async () => {
    await assertSucceeds(getDoc(doc(tech(), 'drones/d1/history/h1')));
    await assertFails(getDoc(doc(farmerA(), 'drones/d1/history/h1')));
  });
  it("les parcelles et rapports d'installation ne s'écrivent que par le serveur", async () => {
    await assertFails(setDoc(doc(tech(), 'parcels/p3'), { clientId: 'A', name: 'Nouvelle' }));
    await assertFails(updateDoc(doc(admin(), 'parcels/p1'), { name: 'x' }));
    await assertFails(deleteDoc(doc(superAdmin(), 'parcels/p1')));
    await assertFails(setDoc(doc(superAdmin(), 'installations/A'), { status: 'completed' }));
  });
  it("les rapports d'installation sont lisibles par le personnel seulement", async () => {
    await assertSucceeds(getDoc(doc(tech(), 'installations/A')));
    await assertFails(getDoc(doc(farmerA(), 'installations/A')));
  });
  it('un compte ne peut être créé ou supprimé que par le serveur', async () => {
    await assertFails(setDoc(doc(superAdmin(), 'users/new'), { role: 'admin' }));
    await assertFails(deleteDoc(doc(superAdmin(), 'users/uA')));
  });
  it("l\'administrateur lit l\'audit mais personne n\'y écrit", async () => {
    await assertSucceeds(getDoc(doc(admin(), 'auditLogs/l1')));
    await assertFails(setDoc(doc(superAdmin(), 'auditLogs/l2'), { action: 'y' }));
  });
  it('seul le super administrateur supprime un client', async () => {
    await assertFails(deleteDoc(doc(admin(), 'clients/B')));
    await assertSucceeds(deleteDoc(doc(superAdmin(), 'clients/B')));
  });
});

describe("suivi des observations par l'agriculteur", () => {
  it("choisit son statut dans une liste fermée : « vérifiée » lui est interdit", async () => {
    for (const st of ['to_review', 'monitoring', 'resolved', 'unconfirmed']) {
      await assertSucceeds(updateDoc(doc(farmerA(), 'observations/o1'), { status: st }));
    }
    await assertFails(updateDoc(doc(farmerA(), 'observations/o1'), { status: 'verified' }));
    await assertFails(updateDoc(doc(farmerA(), 'observations/o1'), { status: 'new' }));
    await assertFails(updateDoc(doc(farmerA(), 'observations/o2'), { status: 'monitoring' })); // autre client
    await assertSucceeds(updateDoc(doc(tech(), 'observations/o1'), { status: 'verified' }));
  });
  it('crée un suivi pour ses propres observations seulement, avec son identité et un type valide', async () => {
    const f = { clientId: 'A', observationId: 'o1', authorId: 'uA', kind: 'comment', comment: 'Je surveille' };
    await assertSucceeds(setDoc(doc(farmerA(), 'followups/n1'), f));
    await assertSucceeds(setDoc(doc(farmerA(), 'followups/n2'), { ...f, kind: 'error_report' }));
    await assertFails(setDoc(doc(farmerA(), 'followups/n3'), { ...f, authorId: 'autre' }));
    await assertFails(setDoc(doc(farmerA(), 'followups/n4'), { ...f, kind: 'verification' }));
    await assertFails(setDoc(doc(farmerA(), 'followups/n5'), { ...f, comment: 'x'.repeat(1001) }));
    await assertFails(setDoc(doc(farmerA(), 'followups/n6'), { ...f, clientId: 'B' }));
    await assertFails(setDoc(doc(farmerA(), 'followups/n7'), { clientId: 'A', observationId: 'o2', authorId: 'uA', kind: 'comment', comment: 'x' })); // observation d'un autre client
  });
  it('un suivi est définitif : ni modification ni suppression', async () => {
    await assertFails(updateDoc(doc(farmerA(), 'followups/f1'), { comment: 'réécrit' }));
    await assertFails(deleteDoc(doc(farmerA(), 'followups/f1')));
    await assertFails(deleteDoc(doc(superAdmin(), 'followups/f1')));
  });
  it('lit ses suivis, pas ceux des autres', async () => {
    await assertSucceeds(getDoc(doc(farmerA(), 'followups/f1')));
    const other = env.authenticatedContext('uB', { role: 'farmer', clientId: 'B' }).firestore();
    await assertFails(getDoc(doc(other, 'followups/f1')));
  });
  it('modifie sa langue et sa voix avec des valeurs valides seulement', async () => {
    await assertSucceeds(updateDoc(doc(farmerA(), 'users/uA'), { locale: 'wo', voice: 'recorded_audio' }));
    await assertFails(updateDoc(doc(farmerA(), 'users/uA'), { locale: 'xx' }));
    await assertFails(updateDoc(doc(farmerA(), 'users/uA'), { voice: 'hurlement' }));
  });
});
