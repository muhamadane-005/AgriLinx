import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { homePathFor } from '../../auth/roles';
import { Logo } from '../../brand/Logo';
import { useI18n } from '../../i18n/I18nProvider';
import { LanguageSwitcher } from '../../layouts/LanguageSwitcher';
import {
  FieldSimulation, type CameraMode, type FarmerState, type FlightState, type Observation, type SimEvent, type SimSpeech, type Stats,
} from '../../sim/FieldSimulation';
import { IRRIGATION, type HistoryPoint, type IrrigationSnapshot } from '../../sim/irrigation';
import { btnPrimary, btnSecondary, card } from '../../ui/kit';
import { IrrigationPanel } from './IrrigationPanel';
import { CROP_SIGN, describeEvent, fmtTime, type Tone } from './simText';
import { useSpeech } from './useSpeech';

const STEPS = ['photo', 'ai', 'gps', 'voice', 'water'] as const;
const TONE: Record<Tone, string> = { info: 'text-forest-900', ok: 'text-forest-700', warn: 'text-critical', ai: 'font-semibold text-forest-900' };
const EMPTY_STATS: Stats = { analyzed: 0, detected: 0, treated: 0, water: 0 };
const EMPTY_IRR: IrrigationSnapshot = { moisture: 55, reading: 55, pump: false, manual: false, fault: false, locked: false, sensorAlert: false, litres: 0 };

interface LogEntry { id: number; at: number; event: SimEvent }

/** Page publique « Comment ça marche » : la simulation 3D et ses commandes. Entièrement simulée, et annoncée comme telle. */
export default function DemoPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const real = [
    ['/app/observations', 'demo.real.observations'], ['/app/map', 'demo.real.map'],
    ['/app/missions', 'demo.real.missions'], ['/app/irrigation', 'demo.real.irrigation'],
  ] as const;
  return (
    <div className="min-h-full bg-canvas">
      <a href="#main" className="sr-only z-50 rounded-lg bg-cream px-4 py-2 font-semibold text-forest-900 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">{t('common.skip')}</a>
      <header className="flex items-center justify-between gap-3 bg-forest-800 px-3 py-2 sm:px-6">
        <Link to={user ? homePathFor(user.role) : '/login'} aria-label="AgriLYNX" className="rounded-lg"><Logo light size={36} /></Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher dark />
          <Link to={user ? homePathFor(user.role) : '/login'} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl bg-cream px-3 text-sm font-bold text-forest-900 hover:bg-white sm:px-4">
            {user ? t('demo.cta.space') : t('demo.cta.login')}
          </Link>
        </div>
      </header>
      <p role="note" className="bg-clay px-4 py-2 text-center text-sm font-bold text-forest-950">{t('demo.banner')}</p>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[1600px] px-4 py-6 focus:outline-none sm:px-6 sm:py-8 xl:px-10">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-forest-900 sm:text-5xl">{t('demo.title')}</h1>
        <p className="mt-2 max-w-3xl text-base text-forest-800 sm:text-lg">{t('demo.lead')}</p>

        <DemoStage />

        <section aria-labelledby="real-title" className="mt-10">
          <h2 id="real-title" className="font-display text-2xl font-semibold text-forest-900">{t('demo.real.title')}</h2>
          <p className="mt-1 text-forest-700">{t('demo.real.lead')}</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {real.map(([to, key]) => (
              <li key={to}><Link to={to} className={`${card} block min-h-11 font-medium text-forest-900 transition hover:bg-leaf-100/60`}>{t(key)}</Link></li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

function DemoStage() {
  const { t, locale } = useI18n();
  const host = useRef<HTMLDivElement>(null);
  const sim = useRef<FieldSimulation | null>(null);
  const [run, setRun] = useState(0);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [steps, setSteps] = useState([false, false, false, false]);
  const [flight, setFlight] = useState<FlightState>('idle');
  const [farmer, setFarmer] = useState<FarmerState>('home');
  const [canGuide, setCanGuide] = useState(false);
  const [obs, setObs] = useState<Observation | null>(null);
  const [irr, setIrr] = useState<IrrigationSnapshot>(EMPTY_IRR);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [distance, setDistance] = useState<number | null>(null);
  const [bubble, setBubble] = useState<SimSpeech | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [voice, setVoice] = useState(true);
  const [speed, setSpeed] = useState(1.5);
  const [cam, setCam] = useState<CameraMode>('free');

  const lang = locale === 'en' ? 'en' : 'fr';
  const speak = useSpeech(voice, lang);
  // Les rappels du moteur sont créés une seule fois : ils lisent toujours la traduction et la voix courantes.
  const live = useRef({ t, speak });
  live.current = { t, speak };
  const walking = useRef(false);
  const bubbleTimer = useRef(0);
  const logId = useRef(0);

  useEffect(() => {
    const el = host.current; if (!el) return;
    setStats(EMPTY_STATS); setLog([]); setSteps([false, false, false, false]); setFlight('idle'); setFarmer('home'); setCanGuide(false);
    setObs(null); setIrr(EMPTY_IRR); setHistory([]); setDistance(null); setBubble(null); setUnsupported(false); setCam('free'); walking.current = false;
    const s = new FieldSimulation(el, {
      onEvent: (event, at) => setLog((l) => [{ id: logId.current++, at, event }, ...l].slice(0, 40)),
      onSpeak: (sp) => {
        const { t: tr, speak: say } = live.current;
        setBubble(sp);
        window.clearTimeout(bubbleTimer.current);
        bubbleTimer.current = window.setTimeout(() => { if (!walking.current) setBubble(null); }, 7000);
        say(tr(sp.key, sp.params), sp.cancel);
      },
      onStep: (i, on) => setSteps((a) => a.map((v, k) => (k === i ? on : v))),
      onStats: setStats,
      onFlight: setFlight,
      onFarmer: (f) => { walking.current = f === 'walk'; setFarmer(f); if (f !== 'walk') setDistance(null); },
      onGuideAvailable: setCanGuide,
      onObservation: setObs,
      onIrrigation: (snap, hist) => { setIrr(snap); setHistory(hist as HistoryPoint[]); },
      onDistance: setDistance,
      onUnsupported: () => setUnsupported(true),
    }, { labels: { mil: live.current.t('sim.crop.mil').toUpperCase(), ara: live.current.t('sim.crop.ara').toUpperCase() } });
    sim.current = s;
    s.setSpeed(speedRef.current);
    return () => { s.dispose(); sim.current = null; window.clearTimeout(bubbleTimer.current); };
  }, [run]);

  const speedRef = useRef(speed); speedRef.current = speed;
  useEffect(() => { sim.current?.setSpeed(speed); }, [speed]);

  const onKey = useCallback((e: KeyboardEvent) => {
    const s = sim.current; if (!s) return;
    const k = e.key;
    if (k === 'ArrowLeft') s.nudgeCamera(0.12, 0); else if (k === 'ArrowRight') s.nudgeCamera(-0.12, 0);
    else if (k === 'ArrowUp') s.nudgeCamera(0, 0.1); else if (k === 'ArrowDown') s.nudgeCamera(0, -0.1);
    else if (k === '+' || k === '=') s.nudgeCamera(0, 0, 0.9); else if (k === '-') s.nudgeCamera(0, 0, 1.1);
    else return;
    e.preventDefault();
  }, []);

  const pickCam = (m: CameraMode) => { setCam(m); sim.current?.setCamera(m); };
  const stepOn = [...steps, irr.pump];
  const flightLabel = flight === 'fly' ? t('demo.btn.flying') : stats.analyzed > 0 ? t('demo.btn.reflight') : t('demo.btn.flight');
  const statItems: Array<[keyof Stats, string]> = [['analyzed', 'demo.stats.analyzed'], ['detected', 'demo.stats.detected'], ['treated', 'demo.stats.treated'], ['water', 'demo.stats.water']];

  return (
    <section aria-label={t('demo.steps.title')} className="mt-6">
      <ol className="grid grid-cols-5 gap-1.5 sm:grid-cols-3 sm:gap-2 lg:grid-cols-5">
        {STEPS.map((id, i) => (
          <li key={id} aria-current={stepOn[i] ? 'step' : undefined}
            className={`rounded-2xl p-1.5 ring-1 transition sm:p-3 ${stepOn[i] ? 'bg-forest-800 text-cream shadow-md ring-forest-800 motion-safe:-translate-y-0.5' : 'bg-white text-forest-900 ring-earth-300/70'}`}>
            <p className="flex flex-col items-center gap-1 text-xs font-extrabold sm:flex-row sm:gap-2 sm:text-base">
              <span aria-hidden="true" className={`flex size-6 items-center justify-center rounded-full text-xs ${stepOn[i] ? 'bg-alert text-forest-950' : 'bg-leaf-100 text-forest-800'}`}>{i + 1}</span>
              {t(`demo.step.${id}.name`)}
            </p>
            <p className={`mt-1 text-sm leading-snug max-sm:sr-only ${stepOn[i] ? 'text-cream/90' : 'text-forest-700'}`}>{t(`demo.step.${id}.desc`, { low: IRRIGATION.LOW, high: IRRIGATION.HIGH })}</p>
          </li>
        ))}
      </ol>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div>
          <div role="group" aria-label={t('demo.stage.label')} aria-describedby="stage-help" tabIndex={0} onKeyDown={onKey}
            className="relative aspect-[4/3] min-h-[300px] w-full overflow-hidden rounded-2xl bg-sky-100 shadow-sm ring-1 ring-earth-300 focus-visible:outline-offset-4 sm:aspect-[16/10]">
            <div ref={host} className="absolute inset-0" />
            {unsupported && <p role="alert" className="absolute inset-0 flex items-center justify-center p-6 text-center font-semibold text-forest-900">{t('demo.stage.unsupported')}</p>}
            <div aria-live="polite" className={`pointer-events-none absolute inset-x-3 top-3 mx-auto max-w-md rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-earth-300 transition ${bubble ? 'opacity-100' : 'opacity-0'}`}>
              {bubble && (
                <>
                  <p className="font-serif text-base italic text-forest-900">« {t(bubble.key, bubble.params)} »</p>
                  {(distance ?? bubble.remaining) != null && farmer === 'walk' && <p className="mt-1 text-xs font-extrabold tracking-wide text-alert">{t('demo.distance', { m: distance ?? bubble.remaining ?? 0 })}</p>}
                </>
              )}
            </div>
          </div>
          <p id="stage-help" className="mt-2 text-sm text-forest-700">{t('demo.stage.help')}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={btnPrimary} disabled={flight === 'fly' || unsupported} onClick={() => sim.current?.startFlight()}>{flightLabel}</button>
            <button type="button" className={btnPrimary} disabled={!canGuide || unsupported} onClick={() => sim.current?.guide()}>{t('demo.btn.guide')}</button>
            <button type="button" className={btnSecondary} onClick={() => setRun((r) => r + 1)}>{t('demo.btn.reset')}</button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div role="group" aria-label={t('demo.cam.label')} className="flex flex-wrap gap-2">
              {(['free', 'drone', 'farmer'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={cam === m} onClick={() => pickCam(m)}
                  className={`${btnSecondary} ${cam === m ? 'bg-leaf-100 ring-2 ring-forest-700' : ''}`}>{t(`demo.cam.${m}`)}</button>
              ))}
            </div>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-forest-800">
              {t('demo.speed')}
              <input type="range" min={0.5} max={4} step={0.5} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-28 accent-forest-700" />
              <span className="w-9 tabular-nums">×{speed}</span>
            </label>
            <button type="button" aria-pressed={voice} className={btnSecondary} onClick={() => setVoice((v) => !v)}>{voice ? t('demo.voice.on') : t('demo.voice.off')}</button>
          </div>
          <p className="mt-3 text-sm text-forest-700">{t('demo.hint')}</p>
        </div>

        <div className="space-y-4">
          <dl className="grid grid-cols-4 gap-2" aria-label={t('demo.title')}>
            {statItems.map(([k, label]) => (
              <div key={k} className="rounded-xl bg-forest-900 p-2 text-center text-cream">
                <dd className="text-xl font-extrabold text-alert">{Math.round(stats[k])}</dd>
                <dt className="text-[11px] leading-tight opacity-90">{t(label)}</dt>
              </div>
            ))}
          </dl>
          {obs && (
            <section aria-labelledby="obs-title" className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-critical/40">
              <h2 id="obs-title" className="text-sm font-extrabold uppercase tracking-wide text-critical">{t('demo.obs.title')}</h2>
              <dl className="mt-2 divide-y divide-earth-300/60 text-sm">
                {([
                  ['demo.obs.crop', t(`sim.crop.${obs.crop}`)], ['demo.obs.sign', t(CROP_SIGN[obs.crop])],
                  ['demo.obs.confidence', `${obs.conf} %`], ['demo.obs.position', obs.gps], ['demo.obs.status', t('demo.obs.toCheck')],
                ] as const).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 py-1.5"><dt className="text-forest-700">{t(k)}</dt><dd className="text-right font-bold">{v}</dd></div>
                ))}
              </dl>
              <p className="mt-2 text-xs text-forest-700">{t('demo.obs.note')}</p>
              <button type="button" className={`${btnPrimary} mt-3`} onClick={() => sim.current?.markTreated()}>{t('demo.obs.treat')}</button>
            </section>
          )}
          <IrrigationPanel snapshot={irr} history={history} onManual={() => sim.current?.toggleManual()} onFault={() => sim.current?.toggleFault()} />
          <section aria-labelledby="log-title" className={`${card} scroll-contain max-h-64 overflow-auto`} tabIndex={0}>
            <h2 id="log-title" className="text-sm font-extrabold uppercase tracking-wide text-forest-900">{t('demo.log.title')}</h2>
            <ul className="mt-2 text-sm">
              {log.map(({ id, at, event }) => {
                const d = describeEvent(event, t);
                return <li key={id} className={`border-b border-earth-300/50 py-1.5 ${TONE[d.tone]}`}><time className="mr-2 font-bold tabular-nums text-forest-700">{fmtTime(at)}</time>{d.text}</li>;
              })}
            </ul>
          </section>
        </div>
      </div>
    </section>
  );
}
