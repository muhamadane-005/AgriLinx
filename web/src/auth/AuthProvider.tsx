import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthService, SessionUser } from './types';

interface AuthValue {
  user: SessionUser | null;
  /** Vrai tant que l'état de connexion initial n'est pas connu. */
  loading: boolean;
  service: AuthService;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ service, children }: { service: AuthService; children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(
    () =>
      service.subscribe((u) => {
        setUser(u);
        setLoading(false);
      }),
    [service],
  );

  const value = useMemo(() => ({ user, loading, service }), [user, loading, service]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}
