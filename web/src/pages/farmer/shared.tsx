import { Link } from 'react-router-dom';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import { positionQuality, uncertaintyRadius } from '../../domain/observations';
import type { TrackingStatus } from '../../domain/observations';
import type { MissionStatus, Observation, ObservationStatus } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import type { MapMarker } from '../../map/MapView';

const OBS_TONES: Record<ObservationStatus, string> = {
  new: 'bg-orange-100 text-orange-900', to_review: 'bg-amber-100 text-amber-900', verified: 'bg-blue-100 text-blue-900',
  monitoring: 'bg-sky-100 text-sky-900', resolved: 'bg-leaf-100 text-forest-800', unconfirmed: 'bg-stone-200 text-stone-700',
};
const MISSION_TONES: Record<MissionStatus, string> = {
  recorded: 'bg-blue-50 text-blue-900', transferring: 'bg-blue-50 text-blue-900', uploaded: 'bg-blue-50 text-blue-900', validating: 'bg-blue-50 text-blue-900',
  processing: 'bg-amber-100 text-amber-900', review_required: 'bg-amber-100 text-amber-900', completed: 'bg-leaf-100 text-forest-800', failed: 'bg-red-100 text-critical',
};
const pill = 'inline-block rounded-full px-3 py-1 text-sm font-bold';

export function ObsStatusBadge({ status }: { status: ObservationStatus }) {
  const { t } = useI18n();
  return <span className={`${pill} ${OBS_TONES[status]}`}>{t(`status.obs.${status}`)}</span>;
}

const TRACKING_TONES: Record<TrackingStatus, string> = { attention: 'bg-orange-100 text-orange-900', monitoring: 'bg-sky-100 text-sky-900', clear: 'bg-leaf-100 text-forest-800' };
/** Statut de suivi d'une parcelle (calculé d'après ses observations ouvertes). */
export function TrackingBadge({ status }: { status: TrackingStatus }) {
  const { t } = useI18n();
  return <span className={`${pill} ${TRACKING_TONES[status]}`}>{t(`tracking.${status}`)}</span>;
}

export function MissionStatusBadge({ status }: { status: MissionStatus }) {
  const { t } = useI18n();
  return <span className={`${pill} ${MISSION_TONES[status]}`}>{t(`status.mission.${status}`)}</span>;
}

/** Photo de l'observation, résolue via l'API (Storage en production, image fictive marquée en démo). */
export function ObservationImage({ obs, className = '' }: { obs: Observation; className?: string }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const { data, loading } = useLoad(() => api.resolveMedia(obs.imagePath), [api, obs.imagePath]);
  const box = `aspect-video w-full rounded-xl bg-leaf-100 ${className}`;
  if (loading) return <div className={`${box} flex items-center justify-center text-sm`}>{t('obs.image.loading')}</div>;
  if (!data) return <div role="status" className={`${box} flex items-center justify-center p-3 text-center text-sm`}>{t('obs.image.missing')}</div>;
  return <img src={data} alt={t('obs.image.alt', { symptom: t(`symptom.${obs.symptom}.name`) })} className={`${box} object-cover`} />;
}

/** Position de l'observation : une position de drone n'est JAMAIS présentée comme celle de la plante. */
export function PositionNote({ obs }: { obs: Observation }) {
  const { t } = useI18n();
  const q = positionQuality(obs);
  const m = Math.round(uncertaintyRadius(obs));
  return (
    <p>
      {q === 'plant_estimate' && t('obs.position.plant', { m })}
      {q === 'drone_only' && t('obs.position.drone', { m })}
      {q === 'unknown' && t('obs.position.unknown')}
    </p>
  );
}

export function observationMarkers(obs: Observation[], t: (k: string, p?: Record<string, string | number>) => string, selectedId?: string | null): MapMarker[] {
  return obs.filter((o) => o.position).map((o) => {
    const approximate = positionQuality(o) !== 'plant_estimate';
    return {
      id: o.id, lng: o.position!.lng, lat: o.position!.lat, radius: uncertaintyRadius(o), approximate, selected: o.id === selectedId,
      label: `${t(`symptom.${o.symptom}.name`)} — ${t(approximate ? 'obs.position.badge.drone' : 'obs.position.badge.plant')}`,
    };
  });
}

export const linkBtn = 'inline-flex min-h-11 items-center rounded-lg border border-forest-800 bg-white px-4 font-semibold text-forest-800 hover:bg-leaf-100';

export function BackLink({ to }: { to: string }) {
  const { t } = useI18n();
  return <Link to={to} className="mb-4 inline-flex min-h-11 items-center font-semibold text-forest-800 underline">← {t('common.back')}</Link>;
}
