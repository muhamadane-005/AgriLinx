import type { Role } from '../domain/types';

export interface SessionUser {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  /** Présent pour les agriculteurs (isolation multi-clients). */
  clientId?: string;
  farmName?: string;
}

export type AuthErrorCode = 'invalid' | 'network' | 'no_role' | 'generic';
export class AuthError extends Error {
  constructor(public code: AuthErrorCode) {
    super(code);
  }
}

export interface AuthService {
  readonly mode: 'demo' | 'production';
  /** Appelle `cb` avec l'utilisateur courant (ou null) ; retourne la fonction de désabonnement. */
  subscribe(cb: (user: SessionUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}
