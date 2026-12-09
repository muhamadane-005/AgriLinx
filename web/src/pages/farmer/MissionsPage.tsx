import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { byDateDesc, isOpen, MISSION_GROUPS, missionDurationMinutes, missionGroup, type MissionGroup } from '../../domain/observations';
import type { Mission } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { MissionsIcon } from '../../ui/icons';
import { btnPrimary, btnSecondary, card, cardLink, EmptyState, PageHeader, useFormatDate } from '../../ui/kit';
import { useFarmerData } from './FarmerData';
import { BackLink, MissionStatusBadge, ObsStatusBadge, ObservationImage } from './shared';

function MissionFacts({ m }: { m: Mission }) {
  const { t } = useI18n();
  const date = useFormatDate();
  const { parcels } = useFarmerData();
  const names = m.parcelIds.map((id) => parcels.find((p) => p.id === id)?.name ?? id).join(', ');
  const min = missionDurationMinutes(m);
  return (
    <div className="space-y-1">
      <p>{t('missions.started', { date: date(m.startedAt) })}</p>
      {min !== null && <p>{t('missions.duration', { min })}</p>}
      <p>{t('missions.parcels', { names })}</p>
    </div>
  );
}

export function MissionsPage() {
  const { t } = useI18n();
  const { missions, observations, parcels } = useFarmerData();
  const date = useFormatDate();
  const [group, setGroup] = useState<MissionGroup | 'all'>('all');
  const list = [...missions].filter((m) => group === 'all' || missionGroup(m) === group).sort(byDateDesc);
  return (
    <section>
      <PageHeader title={t('missions.title')} />
      <p className="mb-4 max-w-3xl text-sm">{t('missions.statusNote')}</p>
      {missions.length > 0 && (
        <div role="group" aria-label={t('missions.filter.label')} className="mb-4 flex flex-wrap gap-2">
          {(['all', ...MISSION_GROUPS] as const).map((g) => (
            <button key={g} type="button" aria-pressed={group === g} className={group === g ? btnPrimary : btnSecondary} onClick={() => setGroup(g)}>{t(`missions.filter.${g}`)}</button>
          ))}
        </div>
      )}
      {list.length === 0 ? <EmptyState icon={<MissionsIcon />} title={t(missions.length === 0 ? 'missions.empty' : 'missions.emptyFilter')} /> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((m) => (
            <li key={m.id}>
              <Link to={`/app/missions/${m.id}`} className={`${cardLink} h-full min-h-16`}>
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-lg font-bold text-forest-900">{date(m.startedAt)}</span>
                  <MissionStatusBadge status={m.status} />
                </span>
                <span className="mt-1 block text-sm">{t('missions.parcels', { names: m.parcelIds.map((id) => parcels.find((p) => p.id === id)?.name ?? id).join(', ') })}</span>
                <span className="mt-0.5 block text-sm">{t('missions.obsCount', { count: observations.filter((o) => o.missionId === m.id).length })}{missionDurationMinutes(m) !== null ? ` · ${t('missions.duration', { min: missionDurationMinutes(m)! })}` : ''}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function MissionDetail() {
  const { id } = useParams();
  const { t } = useI18n();
  const date = useFormatDate();
  const { missions, observations } = useFarmerData();
  const m = missions.find((x) => x.id === id);
  if (!m) return <section><BackLink to="/app/missions" /><p role="alert">{t('missions.notFound')}</p></section>;
  const obs = observations.filter((o) => o.missionId === m.id);
  return (
    <section>
      <PageHeader title={t('obs.mission', { date: date(m.startedAt) })} crumbs={[{ label: t('missions.title'), to: '/app/missions' }, { label: date(m.startedAt) }]} action={<MissionStatusBadge status={m.status} />} />
      <div className={card}>
        <MissionFacts m={m} />
        <h2 className="mt-3 text-lg font-bold text-forest-900">{t('missions.summaryTitle')}</h2>
        <p>{t('missions.summary', { count: obs.length, open: obs.filter(isOpen).length })}</p>
      </div>
      {m.status === 'failed' && (
        <div role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-critical">
          <p className="font-semibold">{t('missions.failedHelp')}</p>
          {m.errorMessage && <p className="mt-1 text-sm">{t('missions.error', { msg: m.errorMessage })}</p>}
        </div>
      )}
      {(m.status === 'processing' || m.status === 'validating' || m.status === 'uploaded' || m.status === 'transferring') && (
        <p role="status" className="mt-4 rounded-xl bg-amber-100 p-4 text-amber-900">{t('missions.processing')}</p>
      )}
      <h2 className="mt-6 text-xl font-bold text-forest-900">{t('missions.observations')}</h2>
      {obs.length === 0 ? <p className="mt-2">{t('missions.noObs')}</p> : (
        <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {obs.map((o) => (
            <li key={o.id}>
              <Link to={`/app/observations/${o.id}`} className={`${cardLink} h-full`}>
                <ObservationImage obs={o} />
                <span className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{t(`symptom.${o.symptom}.name`)}</span><ObsStatusBadge status={o.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
