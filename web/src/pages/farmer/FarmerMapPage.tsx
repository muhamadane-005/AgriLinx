import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { markerTone, summarizeParcel } from '../../domain/observations';
import type { PositionErrorCode, PositionFix } from '../../geo/position';
import { ringCenter } from '../../geo/area';
import { openRing } from '../../geo/types';
import { usePositionSource } from '../../geo/usePositionSource';
import { useI18n } from '../../i18n/I18nProvider';
import { LazyMap } from '../../map/LazyMap';
import type { MapMarker, MapZone } from '../../map/MapView';
import { useFormat } from '../../ui/format';
import { btnSecondary, card, PageHeader, useFormatDate } from '../../ui/kit';
import { useFarmerData } from './FarmerData';
import { linkBtn, ObsStatusBadge, ObservationImage, observationMarkers, PositionNote, TrackingBadge } from './shared';

type Focus = { lng: number; lat: number; zoom: number; nonce: number };

/** Carte de l'exploitation : parcelles (cliquables), observations colorées par statut et position de l'utilisateur. */
export function FarmerMapPage() {
  const { t } = useI18n();
  const date = useFormatDate();
  const f = useFormat();
  const source = usePositionSource();
  const { parcels, observations } = useFarmerData();
  const [params, setParams] = useSearchParams();
  const obsId = params.get('obs');
  const parcelId = params.get('parcel');
  const selected = observations.find((o) => o.id === obsId && o.position);
  const parcel = parcels.find((p) => p.id === parcelId);
  const [me, setMe] = useState<(PositionFix & { simulated: boolean }) | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<PositionErrorCode | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);

  const zones: MapZone[] = useMemo(() => parcels.map((p) => ({ id: p.id, ring: openRing(p.ring), label: `${p.name} — ${p.crop} — ${f.area(p.areaSquareMeters)}`, selected: p.id === parcel?.id })), [parcels, parcel?.id, f]);
  const markers: MapMarker[] = useMemo(() => observationMarkers(observations, t, selected?.id).map((m) => ({ ...m, tone: markerTone(observations.find((o) => o.id === m.id)!) })), [observations, t, selected?.id]);
  const withoutPosition = observations.filter((o) => !o.position).length;

  useEffect(() => {
    if (selected?.position) setFocus({ ...selected.position, zoom: 18, nonce: Date.now() });
    else if (parcel) setFocus({ ...ringCenter(openRing(parcel.ring)), zoom: 17, nonce: Date.now() });
  }, [selected?.id, parcel?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function locate() {
    setLocating(true); setLocError(null);
    let stop = () => undefined as void;
    let done = false;
    stop = source.watch(
      (fix) => { if (done) return; done = true; setMe({ ...fix, simulated: source.kind === 'simulated' }); setFocus({ lng: fix.lng, lat: fix.lat, zoom: 17, nonce: Date.now() }); setLocating(false); queueMicrotask(() => stop()); },
      (code) => { if (done) return; done = true; setLocError(code); setLocating(false); queueMicrotask(() => stop()); },
    );
  }

  const parcelSummary = parcel ? summarizeParcel(parcel.id, observations) : null;
  return (
    <section>
      <PageHeader title={t('mapPage.title')} action={parcels.length > 0 ? <button type="button" className={btnSecondary} disabled={locating} onClick={locate}>{t(locating ? 'mapPage.locating' : 'mapPage.locate')}</button> : undefined} />
      {parcels.length === 0 ? <p>{t('mapPage.empty')}</p> : (
        <>
          {me?.simulated && <p role="status" className="mb-3 rounded-lg bg-alert px-3 py-2 text-sm font-bold text-white">{t('mapPage.meSimulated')}</p>}
          {me && !me.simulated && <p role="status" className="mb-3 text-sm font-semibold text-forest-800">{t('mapPage.meAccuracy', { m: Math.round(me.accuracy) })}</p>}
          {locError && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-critical">{t(`gps.error.${locError}`)}</p>}
          <LazyMap ring={[]} zones={zones} markers={markers} me={me ? { lng: me.lng, lat: me.lat, accuracy: me.accuracy } : null} flyTo={focus} showVertices={false}
            onMarkerClick={(id) => setParams({ obs: id })} onZoneClick={(id) => setParams({ parcel: id })} />
          <p className="mt-3 text-sm">{t('mapPage.hint')}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            <li>{t('mapPage.legendSolid')}</li>
            <li>{t('mapPage.legendDashed')}</li>
            <li>{t('mapPage.legendColors')}</li>
          </ul>
          {withoutPosition > 0 && <p className="mt-2 text-sm">{t('mapPage.noPosition', { count: withoutPosition })}</p>}
        </>
      )}
      {parcel && parcelSummary && !selected && (
        <div className={`${card} mt-4`} role="region" aria-label={t('mapPage.selectedParcel')}>
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-forest-900">{parcel.name} <TrackingBadge status={parcelSummary.tracking} /></h2>
          <p>{t('fields.crop', { crop: parcel.crop })}{parcel.variety ? ` (${parcel.variety})` : ''} · {t('fields.area', { area: f.area(parcel.areaSquareMeters) })}</p>
          <p className="text-sm">{t('fields.obsTotal', { total: parcelSummary.total })}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link className={linkBtn} to={`/app/fields/${parcel.id}`}>{t('mapPage.openField')}</Link>
            <Link className={linkBtn} to={`/app/history?parcel=${parcel.id}`}>{t('fields.seeHistory')}</Link>
          </div>
        </div>
      )}
      {selected && (
        <div className={`${card} mt-4`} role="region" aria-label={t('mapPage.selected')}>
          <h2 className="text-lg font-bold text-forest-900">{t(`symptom.${selected.symptom}.name`)}</h2>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <ObservationImage obs={selected} />
            <div className="space-y-2">
              <p>{date(selected.createdAt)}</p>
              <ObsStatusBadge status={selected.status} />
              <PositionNote obs={selected} />
              <div className="flex flex-wrap gap-2">
                <Link className={linkBtn} to={`/app/observations/${selected.id}`}>{t('mapPage.openSheet')}</Link>
                <Link className={linkBtn} to={`/app/observations/${selected.id}/guide`}>{t('obs.guideMe')}</Link>
                <Link className={linkBtn} to={`/app/map?parcel=${selected.parcelId}`}>{t('mapPage.openField')}</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
