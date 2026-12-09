import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { summarizeParcel } from '../../domain/observations';
import { openRing } from '../../geo/types';
import type { Parcel } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { LazyMap } from '../../map/LazyMap';
import { useFormat } from '../../ui/format';
import { FieldsIcon } from '../../ui/icons';
import { card, cardInteractive, EmptyState, PageHeader, useFormatDate } from '../../ui/kit';
import { useFarmerData } from './FarmerData';
import { BackLink, linkBtn, MissionStatusBadge, ObsStatusBadge, observationMarkers, TrackingBadge } from './shared';

export function FieldsPage() {
  const { t } = useI18n();
  const f = useFormat();
  const date = useFormatDate();
  const { parcels, observations } = useFarmerData();
  return (
    <section>
      <PageHeader title={t('fields.title')} action={parcels.length > 0 ? <Link className={linkBtn} to="/app/map">{t('fields.seeAllOnMap')}</Link> : undefined} />
      {parcels.length === 0 ? <EmptyState icon={<FieldsIcon />} title={t('fields.empty')} /> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {parcels.map((p) => {
            const s = summarizeParcel(p.id, observations);
            return (
              <li key={p.id} className={`${card} flex h-full flex-col`}>
                <Link to={`/app/fields/${p.id}`} className="block min-h-16 rounded-lg focus-visible:outline-offset-4">
                  <span className="flex flex-wrap items-center justify-between gap-2"><span className="text-lg font-bold text-forest-900">{p.name}</span><TrackingBadge status={s.tracking} /></span>
                  <span className="mt-1 block">{t('fields.crop', { crop: p.crop })}{p.variety ? ` (${p.variety})` : ''}</span>
                  <span className="block">{t('fields.area', { area: f.area(p.areaSquareMeters) })}</span>
                  {p.plantedAt && <span className="block text-sm">{t('fields.planted', { date: date(p.plantedAt) })}</span>}
                  <span className="mt-1 block text-sm">{t('fields.obsTotal', { total: s.total })}{s.open > 0 && <strong className="font-semibold text-orange-900"> · {t('fields.obsCount', { count: s.open })}</strong>}</span>
                  {s.last && <span className="block text-sm">{t('fields.lastObs', { symptom: t(`symptom.${s.last.symptom}.name`), date: date(s.last.createdAt) })}</span>}
                </Link>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  <Link className={`${linkBtn} !min-h-10 !px-3 text-sm`} to={`/app/map?parcel=${p.id}`}>{t('fields.seeOnMap')}</Link>
                  <Link className={`${linkBtn} !min-h-10 !px-3 text-sm`} to={`/app/history?parcel=${p.id}`}>{t('fields.seeHistory')}</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function FieldDetail() {
  const { id } = useParams();
  const { t } = useI18n();
  const { parcels } = useFarmerData();
  const parcel = parcels.find((p) => p.id === id);
  if (!parcel) return <section><BackLink to="/app/fields" /><p role="alert">{t('fields.notFound')}</p></section>;
  return <FieldSheet parcel={parcel} />;
}

function FieldSheet({ parcel }: { parcel: Parcel }) {
  const { t } = useI18n();
  const f = useFormat();
  const date = useFormatDate();
  const navigate = useNavigate();
  const { observations, missions } = useFarmerData();
  const obs = observations.filter((o) => o.parcelId === parcel.id);
  const ms = missions.filter((m) => m.parcelIds.includes(parcel.id));
  const summary = summarizeParcel(parcel.id, observations);
  const markers = useMemo(() => observationMarkers(obs, t), [obs, t]);
  return (
    <section>
      <PageHeader title={parcel.name} crumbs={[{ label: t('fields.title'), to: '/app/fields' }, { label: parcel.name }]} />
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-3">
        <div className={card}>
          <p>{t('fields.crop', { crop: parcel.crop })}</p>
          {parcel.variety && <p>{t('fields.variety', { variety: parcel.variety })}</p>}
          <p>{t('fields.area', { area: f.area(parcel.areaSquareMeters) })}</p>
          {parcel.plantedAt && <p>{t('fields.planted', { date: date(parcel.plantedAt) })}</p>}
          {parcel.surveyAccuracyMeters !== undefined && <p className="mt-1 text-sm">{t('fields.accuracy', { m: f.num(parcel.surveyAccuracyMeters, 1) })}</p>}
          <p className="mt-2 flex flex-wrap items-center gap-2"><TrackingBadge status={summary.tracking} /><span className="text-sm">{t('fields.obsTotal', { total: summary.total })}</span></p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link className={`${linkBtn} !min-h-10 !px-3 text-sm`} to={`/app/map?parcel=${parcel.id}`}>{t('fields.seeOnMap')}</Link>
            <Link className={`${linkBtn} !min-h-10 !px-3 text-sm`} to={`/app/history?parcel=${parcel.id}`}>{t('fields.seeHistory')}</Link>
          </div>
        </div>
        <div className="xl:col-span-2">
          <LazyMap ring={openRing(parcel.ring)} showVertices={false} markers={markers} onMarkerClick={(id) => navigate(`/app/observations/${id}`)} label={t('fields.mapLabel', { name: parcel.name })} />
        </div>
      </div>

      <h2 className="mt-6 text-xl font-bold text-forest-900">{t('fields.observations')}</h2>
      {obs.length === 0 ? <p className="mt-2">{t('fields.noObservations')}</p> : (
        <ul className="mt-3 space-y-2">
          {obs.map((o) => (
            <li key={o.id}>
              <Link to={`/app/observations/${o.id}`} className={`${cardInteractive} flex min-h-14 flex-wrap items-center justify-between gap-2`}>
                <span className="font-semibold">{t(`symptom.${o.symptom}.name`)} · {date(o.createdAt)}</span>
                <ObsStatusBadge status={o.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-6 text-xl font-bold text-forest-900">{t('fields.missions')}</h2>
      {ms.length === 0 ? <p className="mt-2">{t('fields.noMissions')}</p> : (
        <ul className="mt-3 space-y-2">
          {ms.map((m) => (
            <li key={m.id}>
              <Link to={`/app/missions/${m.id}`} className={`${cardInteractive} flex min-h-14 flex-wrap items-center justify-between gap-2`}>
                <span className="font-semibold">{date(m.startedAt)}</span>
                <MissionStatusBadge status={m.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
