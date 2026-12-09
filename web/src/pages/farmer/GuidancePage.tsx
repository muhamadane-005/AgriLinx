import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { guidanceMode, uncertaintyRadius } from '../../domain/observations';
import { readGuidance, type GuidanceReading } from '../../geo/bearing';
import type { PositionErrorCode, PositionFix } from '../../geo/position';
import { usePositionSource } from '../../geo/usePositionSource';
import { useI18n } from '../../i18n/I18nProvider';
import { LazyMap } from '../../map/LazyMap';
import { btnPrimary, btnSecondary, card, PageHeader, useFormatDate } from '../../ui/kit';
import { useFarmerData } from './FarmerData';
import { BackLink, linkBtn, ObservationImage, PositionNote } from './shared';

/**
 * Guidage vers une observation : distance et direction GÉNÉRALES (à vol d'oiseau), jamais un itinéraire praticable.
 * - Position de l'observation absente : guidage impossible.
 * - Observation de démonstration (coordonnées fictives) : seule une position SIMULÉE est utilisée, annoncée comme telle.
 * - Observation réelle : GPS de l'appareil uniquement.
 */
export function GuidancePage() {
  const { id } = useParams();
  const { t } = useI18n();
  const { observations, parcels } = useFarmerData();
  const obs = observations.find((o) => o.id === id);
  if (!obs) return <section><BackLink to="/app/observations" /><p role="alert">{t('obs.notFound')}</p></section>;
  const symptom = t(`symptom.${obs.symptom}.name`);
  const parcel = parcels.find((p) => p.id === obs.parcelId);
  return (
    <section>
      <PageHeader title={t('guide.title')} crumbs={[{ label: t('farmer.nav.observations'), to: '/app/observations' }, { label: symptom, to: `/app/observations/${obs.id}` }, { label: t('guide.title') }]} />
      <div className={`${card} mb-4 grid items-center gap-3 sm:grid-cols-[10rem_1fr]`}>
        <ObservationImage obs={obs} />
        <div><p className="text-lg font-bold text-forest-900">{symptom}</p><p>{parcel?.name} {parcel ? `· ${parcel.crop}` : ''}</p><PositionNote obs={obs} /></div>
      </div>
      <Guide obsId={obs.id} />
    </section>
  );
}

function Guide({ obsId }: { obsId: string }) {
  const { t } = useI18n();
  const date = useFormatDate();
  const { observations } = useFarmerData();
  const obs = observations.find((o) => o.id === obsId)!;
  const source = usePositionSource();
  const mode = guidanceMode(obs);
  const simulated = source.kind === 'simulated';
  const [fix, setFix] = useState<PositionFix | null>(null);
  const [error, setError] = useState<PositionErrorCode | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    setError(null);
    return source.watch(setFix, (c) => { setError(c); setActive(false); });
  }, [active, source]);

  const target = obs.position;
  const reading: GuidanceReading | null = useMemo(
    () => (fix && target ? readGuidance(fix, target, uncertaintyRadius(obs), fix.accuracy) : null),
    [fix, target, obs],
  );

  if (mode === 'unavailable' || !target) {
    return (
      <div role="alert" className={`${card} border-l-4 border-alert`}>
        <p className="font-semibold">{t('guide.unavailable')}</p>
        <p className="mt-1 text-sm">{t('guide.unavailableWhy')}</p>
        <p className="mt-3"><Link className={linkBtn} to={`/app/observations/${obs.id}`}>{t('common.back')}</Link></p>
      </div>
    );
  }
  // Une observation réelle ne se guide qu'avec un vrai GPS ; une observation de démonstration, qu'avec la simulation.
  const mismatch = (mode === 'real' && simulated) || (mode === 'demo' && !simulated);
  return (
    <div className="space-y-4">
      {mode === 'demo' && <p role="note" className="rounded-lg border-2 border-alert bg-orange-50 p-3 text-sm font-semibold">{t('guide.demoCoords')}</p>}
      {simulated && <p role="status" className="rounded-lg bg-alert px-3 py-2 text-sm font-bold text-white">{t('guide.simulatedBanner')}</p>}
      {mismatch ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-critical">{t('guide.mismatch')}</p> : (
        <div className={`${card} space-y-3`}>
          {!active ? (
            <button type="button" className={btnPrimary} onClick={() => setActive(true)}>{t(simulated ? 'guide.startSim' : 'guide.start')}</button>
          ) : (
            <div className="flex flex-wrap gap-2">
              {simulated && source.advance && <button type="button" className={btnSecondary} onClick={() => source.advance?.()}>{t('guide.nextSim')}</button>}
              <button type="button" className={btnSecondary} onClick={() => { setActive(false); setFix(null); }}>{t('guide.stop')}</button>
            </div>
          )}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-critical">{t(`gps.error.${error}`)}</p>}
          {active && !fix && !error && <p role="status">{t('guide.waiting')}</p>}
          {reading && fix && (
            <div aria-live="polite" className="grid items-center gap-4 sm:grid-cols-[9rem_1fr]">
              <div className="mx-auto flex size-36 items-center justify-center rounded-full bg-leaf-100 ring-4 ring-leaf-500/40" role="img"
                aria-label={t('guide.arrowLabel', { dir: t(`compass.${reading.compass}`) })}>
                {reading.inZone ? <span className="text-center font-bold text-forest-800">{t('guide.inZoneShort')}</span> : (
                  <svg viewBox="0 0 100 100" className="size-24 transition-transform duration-500 motion-reduce:transition-none" style={{ transform: `rotate(${reading.bearing}deg)` }} aria-hidden="true">
                    <path d="M50 8 78 70 50 58 22 70Z" fill="#36532a" />
                  </svg>
                )}
              </div>
              <div className="space-y-1">
                <p className="font-display text-3xl font-semibold text-forest-900">{reading.distanceMeters < 1000 ? `${Math.round(reading.distanceMeters)} m` : `${(reading.distanceMeters / 1000).toFixed(2)} km`}</p>
                <p className="font-semibold">{reading.inZone ? t('guide.inZone') : t('guide.direction', { dir: t(`compass.${reading.compass}`), deg: Math.round(reading.bearing) })}</p>
                <p className="text-sm">{t(simulated ? 'guide.accuracySim' : 'guide.accuracy', { me: Math.round(fix.accuracy), obs: Math.round(uncertaintyRadius(obs)) })}</p>
                <p className="text-xs">{t('guide.updated', { date: date(fix.at) })}</p>
              </div>
            </div>
          )}
        </div>
      )}
      {fix && target && !mismatch && (
        <LazyMap ring={[]} markers={[{ id: obs.id, lng: target.lng, lat: target.lat, radius: uncertaintyRadius(obs), approximate: false, label: t(`symptom.${obs.symptom}.name`) }]} me={{ lng: fix.lng, lat: fix.lat, accuracy: fix.accuracy }} showVertices={false} />
      )}
      <p role="note" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">{t('guide.limits')}</p>
      <p className="flex flex-wrap gap-2"><Link className={linkBtn} to={`/app/map?obs=${obs.id}`}>{t('obs.seeOnMap')}</Link><Link className={linkBtn} to={`/app/observations/${obs.id}`}>{t('guide.backToSheet')}</Link></p>
    </div>
  );
}
