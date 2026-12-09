import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';
import { getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getDownloadURL, getStorage, ref } from 'firebase/storage';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useAuth } from '../auth/AuthProvider';
import { createDemoApi } from './demoApi';
import { createFirebaseAdminApi } from './firebaseApi';
import type { AdminApi } from './types';

const Ctx = createContext<AdminApi | null>(null);

export function AdminApiProvider({ children }: { children: ReactNode }) {
  const { user, service } = useAuth();
  // Le mode démo lit l'acteur courant à chaque appel (la session peut changer).
  const userRef = useRef(user);
  userRef.current = user;

  const api = useMemo<AdminApi>(() => {
    if (service.mode === 'demo') {
      return createDemoApi(() => (userRef.current ? { uid: userRef.current.uid, role: userRef.current.role } : null));
    }
    const app = getApp();
    const functions = getFunctions(app, 'europe-west1');
    return createFirebaseAdminApi({
      db: getFirestore(app),
      call: async <T,>(name: string, data: unknown) => (await httpsCallable(functions, name)(data)).data as T,
      mediaUrl: (path) => getDownloadURL(ref(getStorage(app), path)),
      authorUid: () => userRef.current?.uid ?? '',
    });
  }, [service]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useAdminApi(): AdminApi {
  const api = useContext(Ctx);
  if (!api) throw new Error('useAdminApi doit être utilisé dans <AdminApiProvider>');
  return api;
}
