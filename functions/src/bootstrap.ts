/**
 * Création du TOUT PREMIER super administrateur (à exécuter une seule fois, depuis un poste de confiance).
 *   npm run build && node lib/bootstrap.js <email> "<Nom affiché>"
 * Identifiants : GOOGLE_APPLICATION_CREDENTIALS (compte de service, JAMAIS dans le dépôt) ou émulateurs
 * (FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST). Refuse de s'exécuter si un super admin existe déjà.
 */
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createUserAccount } from './core/users';

async function main() {
  const [email, name] = process.argv.slice(2);
  if (!email || !name) throw new Error('Usage : node lib/bootstrap.js <email> "<Nom affiché>"');
  initializeApp();
  const db = getFirestore();
  const existing = await db.collection('users').where('role', '==', 'super_admin').limit(1).get();
  if (!existing.empty) throw new Error('Un super administrateur existe déjà : opération refusée.');
  const r = await createUserAccount(db, getAuth(), { uid: 'bootstrap', role: 'super_admin' }, { email, displayName: name, role: 'super_admin' });
  console.log(`Super administrateur créé : ${email}\nMot de passe provisoire (affiché une seule fois) : ${r.temporaryPassword}\nChangez-le dès la première connexion.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
