import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut as fbSignOut, type User,
} from 'firebase/auth';
import { isRole } from './roles';
import { AuthError, type AuthService, type SessionUser } from './types';

export interface FirebaseEnv {
  apiKey?: string; authDomain?: string; projectId?: string; appId?: string;
}

export function readFirebaseEnv(): FirebaseEnv {
  const e = import.meta.env;
  return {
    apiKey: e.VITE_FIREBASE_API_KEY,
    authDomain: e.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: e.VITE_FIREBASE_PROJECT_ID,
    appId: e.VITE_FIREBASE_APP_ID,
  };
}

export function isFirebaseConfigured(env: FirebaseEnv): boolean {
  return !!(env.apiKey && env.authDomain && env.projectId && env.appId);
}

/**
 * Le rôle et le client viennent des custom claims du jeton (posés côté serveur uniquement).
 * Le frontend ne décide jamais d'un rôle : l'accès réel est imposé par les règles Firestore/Storage.
 */
async function toSessionUser(user: User): Promise<SessionUser> {
  const token = await user.getIdTokenResult(true);
  const role = token.claims.role;
  if (!isRole(role)) throw new AuthError('no_role');
  const clientId = typeof token.claims.clientId === 'string' ? token.claims.clientId : undefined;
  return {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName ?? user.email ?? '',
    role,
    clientId,
  };
}

export function createFirebaseAuth(env: FirebaseEnv): AuthService {
  const app = initializeApp({ ...env });
  const auth = getAuth(app);

  return {
    mode: 'production',
    subscribe(cb) {
      return onAuthStateChanged(auth, (user) => {
        if (!user) return cb(null);
        toSessionUser(user).then(cb, () => cb(null));
      });
    },
    async signIn(email, password) {
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await toSessionUser(cred.user); // refuse un compte sans rôle
      } catch (e) {
        if (e instanceof AuthError) {
          await fbSignOut(auth);
          throw e;
        }
        const code = (e as { code?: string }).code ?? '';
        if (code === 'auth/network-request-failed') throw new AuthError('network');
        if (code.startsWith('auth/')) throw new AuthError('invalid');
        throw new AuthError('generic');
      }
    },
    signOut: () => fbSignOut(auth),
  };
}
