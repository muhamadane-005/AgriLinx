import { randomBytes } from 'node:crypto';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { writeAudit } from './audit';
import { DomainError } from './errors';
import { canCreateRole, canManageUser } from './permissions';
import type { Actor, Role } from './types';

const ROLES: Role[] = ['super_admin', 'admin', 'technician', 'farmer', 'advisor'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CreateUserInput { email: string; displayName: string; role: Role; clientId?: string; locale?: string }
const LOCALES = ['fr', 'en', 'wo', 'ser', 'ff'];

function temporaryPassword(): string {
  return randomBytes(12).toString('base64url');
}

/**
 * Crée un compte, pose ses custom claims (rôle, clientId) et son profil.
 * Le mot de passe provisoire est retourné UNE fois et n'est stocké nulle part.
 */
export async function createUserAccount(db: Firestore, auth: Auth, actor: Actor, input: CreateUserInput, origin: 'demo' | 'production' = 'production') {
  const email = input.email?.trim().toLowerCase();
  const displayName = input.displayName?.trim();
  if (!email || !EMAIL.test(email)) throw new DomainError('invalid', 'Adresse e-mail invalide');
  if (!displayName) throw new DomainError('invalid', 'Nom obligatoire');
  if (!ROLES.includes(input.role)) throw new DomainError('invalid', 'Rôle inconnu');
  if (!canCreateRole(actor, input.role)) {
    throw new DomainError('forbidden', `Le rôle « ${actor.role} » ne peut pas créer un compte « ${input.role} »`);
  }
  const needsClient = input.role === 'farmer' || input.role === 'advisor';
  if (needsClient) {
    if (!input.clientId) throw new DomainError('invalid', 'Un compte agriculteur ou conseiller doit être rattaché à un client');
    const client = await db.doc(`clients/${input.clientId}`).get();
    if (!client.exists) throw new DomainError('not_found', `Client introuvable : ${input.clientId}`);
  } else if (input.clientId) {
    throw new DomainError('invalid', 'Seuls les agriculteurs et conseillers sont rattachés à un client');
  }

  const password = temporaryPassword();
  let uid: string;
  try {
    uid = (await auth.createUser({ email, displayName, password })).uid;
  } catch (e) {
    if ((e as { code?: string }).code === 'auth/email-already-exists') {
      throw new DomainError('conflict', 'Un compte existe déjà avec cette adresse e-mail');
    }
    throw e;
  }

  try {
    await auth.setCustomUserClaims(uid, needsClient ? { role: input.role, clientId: input.clientId } : { role: input.role });
    const now = new Date().toISOString();
    await db.runTransaction(async (tx) => {
      tx.set(db.doc(`users/${uid}`), {
        id: uid, email, displayName, role: input.role, ...(needsClient ? { clientId: input.clientId } : {}),
        locale: input.locale && LOCALES.includes(input.locale) ? input.locale : 'fr', voice: 'synthesis', disabled: false, origin, createdAt: now, updatedAt: now,
      });
      writeAudit(tx, db, actor, { action: 'user.create', target: { type: 'user', id: uid }, details: { role: input.role } }, now);
    });
  } catch (e) {
    await auth.deleteUser(uid).catch(() => undefined); // pas de compte à moitié créé
    throw e;
  }
  return { uid, temporaryPassword: password };
}

export async function setUserDisabled(db: Firestore, auth: Auth, actor: Actor, uid: string, disabled: boolean) {
  if (uid === actor.uid) throw new DomainError('invalid', 'Vous ne pouvez pas désactiver votre propre compte');
  const ref = db.doc(`users/${uid}`);
  const snap = await ref.get();
  if (!snap.exists) throw new DomainError('not_found', `Utilisateur introuvable : ${uid}`);
  const targetRole = snap.data()!.role as Role;
  if (!canManageUser(actor, targetRole)) throw new DomainError('forbidden', `Le rôle « ${actor.role} » ne peut pas gérer un compte « ${targetRole} »`);

  await auth.updateUser(uid, { disabled });
  if (disabled) await auth.revokeRefreshTokens(uid);
  const now = new Date().toISOString();
  await db.runTransaction(async (tx) => {
    tx.update(ref, { disabled, updatedAt: now });
    writeAudit(tx, db, actor, { action: disabled ? 'user.disable' : 'user.enable', target: { type: 'user', id: uid } }, now);
  });
  return { uid, disabled };
}
