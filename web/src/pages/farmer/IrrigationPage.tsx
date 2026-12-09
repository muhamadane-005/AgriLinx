import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { IRRIGATION } from '../../sim/irrigation';
import { useIrrigationSim } from '../../sim/useIrrigationSim';
import { DropIcon } from '../../ui/icons';
import { card, EmptyState, PageHeader } from '../../ui/kit';
import { IrrigationPanel } from '../demo/IrrigationPanel';
import { describeIrrigation, fmtTime } from '../demo/simText';

/**
 * Arrosage : en mode démonstration, la régulation est SIMULÉE (aucun capteur réel) et la page le dit clairement.
 * En production, tant qu'aucun capteur n'est connecté, elle l'indique au lieu d'afficher des valeurs inventées.
 */
export function IrrigationPage() {
  const { service } = useAuth();
  const { t } = useI18n();
  return (
    <section>
      <PageHeader title={t('farmer.nav.irrigation')} description={t('irrigation.page.lead', { low: IRRIGATION.LOW, high: IRRIGATION.HIGH })} />
      {service.mode === 'demo' ? <SimulatedIrrigation /> : (
        <EmptyState icon={<DropIcon />} title={t('irrigation.none.title')} hint={t('irrigation.none.body')} />
      )}
    </section>
  );
}

function SimulatedIrrigation() {
  const { t } = useI18n();
  const { snapshot, history, log, toggleManual, toggleFault } = useIrrigationSim(2);
  return (
    <>
      <p role="note" className="mb-4 rounded-xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900">{t('irrigation.page.banner')}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <IrrigationPanel snapshot={snapshot} history={history} onManual={toggleManual} onFault={toggleFault} />
        <section aria-labelledby="irr-log" className={`${card} scroll-contain max-h-96 overflow-auto`} tabIndex={0}>
          <h2 id="irr-log" className="text-base font-bold text-forest-900">{t('irrigation.page.logTitle')}</h2>
          {log.length === 0 && <p className="mt-2 text-sm text-forest-700">{t('irrigation.page.logEmpty')}</p>}
          <ul className="mt-2 text-sm">
            {log.map(({ id, at, event }) => {
              const d = describeIrrigation(event, t);
              return <li key={id} className={`border-b border-forest-900/10 py-2 ${d.tone === 'warn' ? 'text-critical' : 'text-forest-900'}`}><time className="mr-2 font-bold tabular-nums text-forest-700">{fmtTime(at)}</time>{d.text}</li>;
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
