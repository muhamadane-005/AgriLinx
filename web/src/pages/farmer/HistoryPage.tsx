import { Link, useSearchParams } from 'react-router-dom';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import { useI18n } from '../../i18n/I18nProvider';
import { HistoryIcon } from '../../ui/icons';
import { btnSecondary, cardLink, EmptyState, ErrorBox, PageHeader, useFormatDate } from '../../ui/kit';
import { useFarmerData } from './FarmerData';

interface Event { key: string; at: string; to: string; text: string }

/** Frise chronologique : vols, observations et actions de l'agriculteur, du plus récent au plus ancien. */
export function HistoryPage() {
  const { t } = useI18n();
  const api = useAdminApi();
  const date = useFormatDate();
  const { clientId, parcels, missions: allMissions, observations: allObservations } = useFarmerData();
  const [params, setParams] = useSearchParams();
  const parcel = parcels.find((p) => p.id === params.get('parcel'));
  const missions = parcel ? allMissions.filter((m) => m.parcelIds.includes(parcel.id)) : allMissions;
  const observations = parcel ? allObservations.filter((o) => o.parcelId === parcel.id) : allObservations;
  const { data: followUps, error } = useLoad(() => api.listFollowUps({ clientId }), [api, clientId]);
  const symptomOf = (obsId: string) => {
    const o = allObservations.find((x) => x.id === obsId);
    return o ? t(`symptom.${o.symptom}.name`) : obsId;
  };
  const events: Event[] = [
    ...missions.map((m) => ({ key: `m-${m.id}`, at: m.startedAt, to: `/app/missions/${m.id}`, text: t('history.mission', { status: t(`status.mission.${m.status}`) }) })),
    ...observations.map((o) => ({ key: `o-${o.id}`, at: o.createdAt, to: `/app/observations/${o.id}`, text: t('history.observation', { symptom: t(`symptom.${o.symptom}.name`) }) })),
    ...(followUps ?? []).filter((f) => !parcel || observations.some((o) => o.id === f.observationId)).map((f) => ({ key: `f-${f.id}`, at: f.createdAt, to: `/app/observations/${f.observationId}`, text: t('history.followup', { kind: t(`obs.timeline.kind.${f.kind}`), symptom: symptomOf(f.observationId) }) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <section>
      <PageHeader title={t('history.title')} />
      <p className="mb-4 max-w-3xl">{t('history.intro')}</p>
      {parcel && (
        <p role="status" className="mb-4 flex flex-wrap items-center gap-3 font-semibold text-forest-800">
          {t('history.filtered', { name: parcel.name })}
          <button type="button" className={btnSecondary} onClick={() => setParams({})}>{t('history.showAll')}</button>
        </p>
      )}
      <ErrorBox error={error} />
      {events.length === 0 ? <EmptyState icon={<HistoryIcon />} title={t('history.empty')} /> : (
        <ol className="max-w-3xl space-y-2 border-l-2 border-leaf-500/60 pl-4">
          {events.map((e) => (
            <li key={e.key}>
              <Link to={e.to} className={`${cardLink} min-h-14`}>
                <span className="block text-sm">{date(e.at)}</span>
                <span className="block font-semibold">{e.text}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
