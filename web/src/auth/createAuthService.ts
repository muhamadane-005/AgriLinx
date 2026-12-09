import { createDemoAuth } from './demoAuth';
import { createFirebaseAuth, isFirebaseConfigured, readFirebaseEnv } from './firebaseAuth';
import type { AuthService } from './types';

export type AppMode = 'demo' | 'production';

/** Le mode est explicite : jamais de bascule silencieuse entre démo et production. */
export function resolveMode(): AppMode {
  return import.meta.env.VITE_AGRILYNX_MODE === 'production' ? 'production' : 'demo';
}

export type AuthSetup =
  | { ok: true; service: AuthService }
  | { ok: false; reason: 'firebase_config_missing' };

export function createAuthService(mode: AppMode = resolveMode()): AuthSetup {
  if (mode === 'demo') return { ok: true, service: createDemoAuth() };
  const env = readFirebaseEnv();
  if (!isFirebaseConfigured(env)) return { ok: false, reason: 'firebase_config_missing' };
  return { ok: true, service: createFirebaseAuth(env) };
}
