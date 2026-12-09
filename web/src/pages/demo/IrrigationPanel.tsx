import { useI18n } from '../../i18n/I18nProvider';
import { IRRIGATION, type HistoryPoint, type IrrigationSnapshot } from '../../sim/irrigation';
import { btnSecondary, btnDangerSolid } from '../../ui/kit';

const W = 240, H = 64, N = 120;

/**
 * Courbe d'humidité : pointillés aux seuils, bandes bleues quand la pompe marche. Le tracé s'étire à la largeur
 * disponible ; les libellés des seuils sont du HTML (leur taille ne se déforme pas avec le tracé).
 */
function Chart({ history, label }: { history: readonly HistoryPoint[]; label: string }) {
  const y = (v: number) => H - 4 - (v / 100) * (H - 8);
  const x = (i: number) => (i / (N - 1)) * W;
  const pts = history.map((p, i) => `${x(i).toFixed(1)},${y(p.moisture).toFixed(1)}`).join(' ');
  return (
    <div className="relative mt-3 h-20 overflow-hidden rounded-lg bg-mist lg:h-32">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} className="block size-full">
        {history.map((p, i) => p.pump && <rect key={i} x={x(i)} y={0} width={W / N + 0.6} height={H} fill="rgba(31,111,168,.16)" />)}
        {[IRRIGATION.LOW, IRRIGATION.HIGH].map((v) => (
          <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="#5a6a5e" strokeDasharray="3 3" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {history.length > 1 && <polyline points={pts} fill="none" stroke="#1f6fa8" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      {[IRRIGATION.LOW, IRRIGATION.HIGH].map((v) => (
        <span key={v} aria-hidden="true" className="absolute left-1.5 -translate-y-full text-[0.65rem] font-bold leading-none text-forest-800" style={{ top: `${(y(v) / H) * 100}%` }}>{v} %</span>
      ))}
    </div>
  );
}

/**
 * Tableau de bord de l'arrosage SIMULÉ : jauge, état de la pompe, courbe, arrêt manuel et panne de capteur simulée.
 * Utilisé par la démonstration 3D et par la page « Arrosage » (en mode démo uniquement).
 */
export function IrrigationPanel({ snapshot: s, history, onManual, onFault, headingId = 'irrigation-heading' }: {
  snapshot: IrrigationSnapshot; history: readonly HistoryPoint[]; onManual: () => void; onFault: () => void; headingId?: string;
}) {
  const { t } = useI18n();
  const pct = (v: number) => `${Math.round(v)} %`;
  const pumpLabel = s.locked ? t('irrigation.pump.locked') : s.pump ? t('irrigation.pump.on') : t('irrigation.pump.off');
  const pumpTone = s.locked ? 'bg-critical text-white' : s.pump ? 'bg-sky-700 text-white' : 'bg-stone-200 text-stone-700';
  return (
    <section aria-labelledby={headingId} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-forest-900/10 sm:p-5">
      <h2 id={headingId} className="text-base font-bold text-forest-900">{t('irrigation.title')}</h2>
      <div className="mt-3 flex gap-4">
        <div className="relative h-32 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-sky-700 bg-white" role="img" aria-label={`${t('irrigation.moisture')} : ${pct(s.moisture)}`}>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-b from-sky-400 to-sky-700 transition-[height] duration-300" style={{ height: `${s.moisture}%` }} />
          {[IRRIGATION.LOW, IRRIGATION.HIGH].map((v) => <div key={v} className="absolute -inset-x-0.5 border-t-2 border-dashed border-forest-950" style={{ bottom: `${v}%` }} />)}
          {s.fault && <div className="absolute inset-x-0 h-[3px] bg-critical" style={{ bottom: `${s.reading}%` }} />}
        </div>
        <dl className="min-w-0 flex-1 text-sm leading-relaxed text-forest-900">
          <dt className="text-forest-700">{t('irrigation.moisture')}</dt>
          <dd className="text-2xl font-extrabold text-sky-800">{pct(s.moisture)}</dd>
          <dt className="mt-1 text-forest-700">{t('irrigation.reading')}</dt>
          <dd className="font-bold">{pct(s.reading)}{s.fault && <span className="font-semibold text-critical"> ({t('irrigation.frozen')})</span>}</dd>
          <dt className="mt-1 text-forest-700">{t('irrigation.pump')}</dt>
          <dd><span role="status" className={`inline-block rounded-full px-3 py-0.5 text-xs font-extrabold ${pumpTone}`}>{pumpLabel}</span></dd>
        </dl>
      </div>
      <p className="mt-2 text-xs text-forest-700">{t('irrigation.thresholds', { low: IRRIGATION.LOW, high: IRRIGATION.HIGH })} · {t('irrigation.litres', { litres: Math.round(s.litres) })}</p>
      <Chart history={history} label={t('irrigation.chart')} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onManual} aria-pressed={s.manual} className={s.manual ? btnDangerSolid : btnSecondary}>{s.manual ? t('irrigation.btn.auto') : t('irrigation.btn.manual')}</button>
        <button type="button" onClick={onFault} aria-pressed={s.fault} className={s.fault ? btnDangerSolid : btnSecondary}>{s.fault ? t('irrigation.btn.repair') : t('irrigation.btn.fault')}</button>
      </div>
    </section>
  );
}
