import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { activeFilterCount, DEFAULT_OBS_FILTERS, filterObservations, SYMPTOMS, type ObsFilters, type StatusFilter } from '../../domain/observations';
import { useI18n } from '../../i18n/I18nProvider';
import { ObservationsIcon } from '../../ui/icons';
import { btnPrimary, btnSecondary, cardLink, EmptyState, Field, inputCls, PageHeader, useFormatDate } from '../../ui/kit';
import { useFarmerData } from './FarmerData';
import { loadObsFilters, saveObsFilters } from './obsFilters';
import { ObsStatusBadge, ObservationImage } from './shared';

const STATUS_CHIPS: StatusFilter[] = ['open', 'all', 'examine', 'verified'];

export function ObservationsPage() {
  const { t } = useI18n();
  const date = useFormatDate();
  const { observations, parcels } = useFarmerData();
  const [filters, setFilters] = useState<ObsFilters>(loadObsFilters);
  const set = <K extends keyof ObsFilters>(k: K, v: ObsFilters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  useEffect(() => saveObsFilters(filters), [filters]);
  const crops = useMemo(() => [...new Set(parcels.map((p) => p.crop))].sort(), [parcels]);
  const list = useMemo(() => filterObservations(observations, filters, parcels), [observations, filters, parcels]);
  const extra = activeFilterCount(filters);
  return (
    <section>
      <PageHeader title={t('obs.title')} />
      <p className="mb-4 max-w-3xl">{t('obs.intro')}</p>
      <div role="group" aria-label={t('obs.filter.label')} className="mb-3 flex flex-wrap gap-2">
        {STATUS_CHIPS.map((k) => (
          <button key={k} type="button" aria-pressed={filters.status === k} className={filters.status === k ? btnPrimary : btnSecondary} onClick={() => set('status', k)}>{t(`obs.filter.${k}`)}</button>
        ))}
      </div>
      <form onSubmit={(e) => e.preventDefault()} aria-label={t('obs.filters.title')} className="mb-4 grid gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-forest-900/10 sm:grid-cols-2 lg:grid-cols-5">
        <Field label={t('obs.filters.parcel')}>
          <select className={inputCls} value={filters.parcelId} onChange={(e) => set('parcelId', e.target.value)}>
            <option value="">{t('obs.filters.any')}</option>
            {parcels.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label={t('obs.filters.crop')}>
          <select className={inputCls} value={filters.crop} onChange={(e) => set('crop', e.target.value)}>
            <option value="">{t('obs.filters.any')}</option>
            {crops.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label={t('obs.filters.symptom')}>
          <select className={inputCls} value={filters.symptom} onChange={(e) => set('symptom', e.target.value)}>
            <option value="">{t('obs.filters.any')}</option>
            {SYMPTOMS.map((s) => <option key={s} value={s}>{t(`symptom.${s}.name`)}</option>)}
          </select>
        </Field>
        <Field label={t('obs.filters.from')}><input className={inputCls} type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => set('from', e.target.value)} /></Field>
        <Field label={t('obs.filters.to')}><input className={inputCls} type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set('to', e.target.value)} /></Field>
      </form>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p role="status" className="font-semibold text-forest-800">{t('obs.filters.count', { count: list.length })}</p>
        {(extra > 0 || filters.status !== DEFAULT_OBS_FILTERS.status) && (
          <button type="button" className={btnSecondary} onClick={() => setFilters(DEFAULT_OBS_FILTERS)}>{t('obs.filters.reset')}</button>
        )}
      </div>
      {list.length === 0 ? <EmptyState icon={<ObservationsIcon />} title={t('obs.empty')} action={(filters.status !== 'all' || extra > 0) && observations.length > 0 ? <button type="button" className={btnSecondary} onClick={() => setFilters({ ...DEFAULT_OBS_FILTERS, status: 'all' })}>{t('obs.filter.all')}</button> : undefined} /> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {list.map((o) => (
            <li key={o.id}>
              <Link to={`/app/observations/${o.id}`} className={`${cardLink} grid h-full min-h-20 grid-cols-[7rem_1fr] gap-3 sm:grid-cols-1 sm:content-start`} aria-label={`${t(`symptom.${o.symptom}.name`)} — ${date(o.createdAt)}`}>
                <ObservationImage obs={o} />
                <span className="flex flex-col gap-1">
                  <span className="text-lg font-bold text-forest-900">{t(`symptom.${o.symptom}.name`)}</span>
                  <span className="text-sm">{parcels.find((p) => p.id === o.parcelId)?.name} · {date(o.createdAt)}</span>
                  <span className="text-sm">{t('obs.confidence', { pct: Math.round(o.confidence * 100) })}</span>
                  <span><ObsStatusBadge status={o.status} /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
