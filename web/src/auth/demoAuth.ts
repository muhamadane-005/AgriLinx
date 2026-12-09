import { AuthError, type AuthService, type SessionUser } from './types';

/**
 * Authentification de DÉMONSTRATION : comptes fictifs locaux, aucune sécurité réelle.
 * Elle n'est instanciée qu'en mode démo et n'est jamais embarquée comme chemin de production.
 */
export const DEMO_ACCOUNTS: Array<SessionUser & { password: string }> = [
  { uid: 'demo-superadmin', email: 'superadmin@demo.agrilynx.test', password: 'demo-superadmin', displayName: 'Awa Démo (super admin)', role: 'super_admin' },
  { uid: 'demo-admin', email: 'admin@demo.agrilynx.test', password: 'demo-admin', displayName: 'Ibrahima Démo (admin)', role: 'admin' },
  { uid: 'demo-tech', email: 'technicien@demo.agrilynx.test', password: 'demo-technicien', displayName: 'Moussa Démo (technicien)', role: 'technician' },
  { uid: 'demo-farmer', email: 'agriculteur@demo.agrilynx.test', password: 'demo-agriculteur', displayName: 'Ferme Diallo (démo)', role: 'farmer', clientId: 'demo-client-1', farmName: 'Ferme Diallo (fictive)' },
];

const KEY = 'agrilynx.demo.session';

export function createDemoAuth(): AuthService {
  const listeners = new Set<(u: SessionUser | null) => void>();

  const read = (): SessionUser | null => {
    try {
      const uid = sessionStorage.getItem(KEY);
      const acc = DEMO_ACCOUNTS.find((a) => a.uid === uid);
      if (!acc) return null;
      const { password: _pw, ...user } = acc;
      return user;
    } catch {
      return null;
    }
  };
  const emit = () => listeners.forEach((cb) => cb(read()));

  return {
    mode: 'demo',
    subscribe(cb) {
      listeners.add(cb);
      cb(read());
      return () => listeners.delete(cb);
    },
    async signIn(email, password) {
      const acc = DEMO_ACCOUNTS.find((a) => a.email === email.trim().toLowerCase() && a.password === password);
      if (!acc) throw new AuthError('invalid');
      sessionStorage.setItem(KEY, acc.uid);
      emit();
    },
    async signOut() {
      sessionStorage.removeItem(KEY);
      emit();
    },
  };
}
