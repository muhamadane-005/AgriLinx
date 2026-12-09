import { createContext, useContext, type ReactNode } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import type { Mission, Observation, Parcel } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { ErrorBox, ListSkeleton } from '../../ui/kit';

interface FarmerDataValue {
  clientId: string;
  parcels: Parcel[];
  missions: Mission[];
  observations: Observation[];
  reload: () => Promise<void>;
}

const Ctx = createContext<FarmerDataValue | null>(null);

/**
 * Charge une fois les parcelles, missions et observations de l'exploitation de l'utilisateur.
 * Toutes les requêtes filtrent par clientId (les règles de sécurité l'exigent : on ne lit jamais « tout »).
 */
export function FarmerDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const api = useAdminApi();
  const clientId = user?.clientId;
  const { data, error, reload } = useLoad(async () => {
    if (!clientId) return null;
    const [parcels, missions, observations] = await Promise.all([
      api.listParcels({ clientId }), api.listMissions({ clientId }), api.listObservations({ clientId }),
    ]);
    return { parcels, missions, observations };
  }, [api, clientId]);

  if (!clientId) return <p role="alert" className="rounded-lg bg-amber-100 p-4 text-amber-900">{t('farmer.noClient')}</p>;
  if (error) return <ErrorBox error={error} onRetry={() => void reload()} />;
  if (!data) return <ListSkeleton />;
  return <Ctx.Provider value={{ clientId, ...data, reload }}>{children}</Ctx.Provider>;
}

export function useFarmerData(): FarmerDataValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFarmerData doit être utilisé dans <FarmerDataProvider>');
  return v;
}
