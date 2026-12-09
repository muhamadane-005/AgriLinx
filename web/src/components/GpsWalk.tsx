import { useEffect, useRef, useState } from 'react';
import type { PositionErrorCode, PositionFix, PositionSource } from '../geo/position';
import {
  addPoint, closeSurvey, initialSurvey, movePoint, pauseSurvey, qualityOf, removePoint, reopenSurvey, resumeSurvey,
  startSurvey, summarize, undoLast, type AddResult, type SurveyState, type SurveySummary,
} from '../geo/survey';
import type { Ring } from '../geo/types';
import { useI18n } from '../i18n/I18nProvider';
import { LazyMap } from '../map/LazyMap';
import { btnPrimary, btnSecondary } from '../ui/kit';
import { useFormat } from '../ui/format';

export type GpsResult = SurveySummary & { closed: true };

/** Relevé GPS à pied : un point à la fois, précision toujours affichée, mauvais points écartés. */
export function GpsWalk({ source, others, onResult }: { source: PositionSource; others: Ring[]; onResult: (r: GpsResult | null) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [state, setState] = useState<SurveyState>(initialSurvey);
  const [fix, setFix] = useState<PositionFix | null>(null);
  const [posError, setPosError] = useState<PositionErrorCode | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingWeak, setPendingWeak] = useState(false);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const watching = state.status === 'running' || state.status === 'paused';
  useEffect(() => {
    if (!watching) return;
    setPosError(null);
    return source.watch((x) => { setFix(x); setPendingWeak(false); }, (code) => setPosError(code));
  }, [watching, source]);

  // Le parent ne reçoit un résultat que pour un contour fermé.
  const wasClosed = useRef(false);
  useEffect(() => {
    if (state.status === 'closed') { wasClosed.current = true; onResultRef.current({ ...summarize(state), closed: true }); }
    else if (wasClosed.current) { wasClosed.current = false; onResultRef.current(null); }
  }, [state]);

  function record(confirmWeak: boolean) {
    if (!fix) return;
    const r: AddResult = addPoint(state, fix, { confirmWeak });
    if (r.ok) { setState(r.state); setMessage(null); setPendingWeak(false); return; }
    if (r.reason === 'needs_confirmation') { setPendingWeak(true); setMessage(null); return; }
    setMessage(t(`gps.reject.${r.reason}`));
  }

  const q = fix ? qualityOf(fix.accuracy) : null;
  const sum = summarize(state);
  const simulated = source.kind === 'simulated';

  return (
    <div className="space-y-3">
      {simulated && <p role="status" className="rounded-lg bg-alert px-3 py-2 text-sm font-bold text-white">{t('gps.simulatedBanner')}</p>}
      {posError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-critical">{t(`gps.error.${posError}`)}</p>}

      <div className="rounded-xl bg-white p-3 ring-1 ring-earth-300" aria-live="polite">
        <p className="font-bold">{t('gps.fix.title')}</p>
        {fix ? (
          <p>
            {fix.lat.toFixed(6)}, {fix.lng.toFixed(6)} · {t('gps.fix.accuracy', { value: f.num(fix.accuracy, 1) })}{' '}
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${q === 'good' ? 'bg-leaf-100 text-forest-800' : q === 'weak' ? 'bg-amber-100 text-amber-900' : 'bg-red-100 text-critical'}`}>
              {t(`gps.quality.${q}`)}
            </span>
          </p>
        ) : <p>{t('gps.fix.none')}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        {state.status === 'idle' && <button type="button" className={btnPrimary} onClick={() => setState(startSurvey(state))}>{t('gps.start')}</button>}
        {state.status === 'running' && (
          <>
            <button type="button" className={btnPrimary} disabled={!fix} onClick={() => record(false)}>{t('gps.record')}</button>
            <button type="button" className={btnSecondary} onClick={() => setState(pauseSurvey(state))}>{t('gps.pause')}</button>
          </>
        )}
        {state.status === 'paused' && <button type="button" className={btnPrimary} onClick={() => setState(resumeSurvey(state))}>{t('gps.resume')}</button>}
        {(state.status === 'running' || state.status === 'paused') && state.points.length > 0 && (
          <button type="button" className={btnSecondary} onClick={() => setState(undoLast(state))}>{t('gps.undo')}</button>
        )}
        {(state.status === 'running' || state.status === 'paused') && state.points.length >= 3 && (
          <button type="button" className={btnSecondary} onClick={() => setState(closeSurvey(pauseSurvey(state)))}>{t('gps.close')}</button>
        )}
        {state.status === 'closed' && <button type="button" className={btnSecondary} onClick={() => setState(reopenSurvey(state))}>{t('gps.reopen')}</button>}
        {simulated && source.advance && watching && <button type="button" className={btnSecondary} onClick={() => source.advance?.()}>{t('gps.simulateNext')}</button>}
      </div>

      {pendingWeak && fix && (
        <div role="alert" className="rounded-lg bg-amber-50 p-3">
          <p className="font-medium">{t('gps.weakWarning', { value: f.num(fix.accuracy, 1) })}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className={btnSecondary} onClick={() => record(true)}>{t('gps.recordAnyway')}</button>
            <button type="button" className={btnSecondary} onClick={() => setPendingWeak(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}
      {message && <p role="alert" className="rounded-lg bg-red-50 p-3 font-medium text-critical">{message}</p>}

      <LazyMap
        ring={state.points}
        others={others}
        me={fix && watching ? fix : null}
        editable={state.status === 'paused' || state.status === 'closed'}
        onRingChange={(next) => {
          let s = state;
          next.forEach((p, i) => { if (state.points[i] && (state.points[i].lng !== p.lng || state.points[i].lat !== p.lat)) s = movePoint(s, i, p); });
          setState(s);
        }}
      />
      {(state.status === 'paused' || state.status === 'closed') && <p className="text-sm text-forest-700">{t('gps.dragHint')}</p>}

      {state.points.length > 0 && (
        <ol className="space-y-1 text-sm">
          {state.points.map((p, i) => (
            <li key={`${p.at}-${i}`} className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1 ring-1 ring-earth-300">
              <span>{i + 1}. {p.lat.toFixed(6)}, {p.lng.toFixed(6)} · ± {f.num(p.accuracy, 1)} m</span>
              {state.status !== 'closed' && (
                <button type="button" className="min-h-9 rounded px-2 font-semibold text-critical" onClick={() => setState(removePoint(state, i))}
                  aria-label={t('gps.removePoint', { n: i + 1 })}>✕</button>
              )}
            </li>
          ))}
        </ol>
      )}
      {state.points.length >= 3 && <p className="text-sm text-forest-700">{t('gps.liveArea', { area: f.area(sum.areaSquareMeters) })}</p>}
    </div>
  );
}
