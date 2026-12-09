import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import { useAssistant } from '../../assistant/AssistantProvider';
import { DISEASE_CLASSES } from '../../domain/diseaseClasses';
import { CAUSE_COUNT, FARMER_STATUSES, filterObservations, sameZone } from '../../domain/observations';
import type { FollowUp, Observation, ObservationStatus } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { btnPrimary, btnSecondary, BusyLabel, card, ErrorBox, Field, inputCls, PageHeader, useFormatDate } from '../../ui/kit';
import { useFarmerData } from './FarmerData';
import { loadObsFilters } from './obsFilters';
import { BackLink, linkBtn, ObsStatusBadge, ObservationImage, PositionNote } from './shared';

type Panel = null | 'error' | 'comment' | 'intervention';

export function ObservationSheet() {
  const { id } = useParams();
  const { t } = useI18n();
  const { observations, parcels, missions } = useFarmerData();
  const obs = observations.find((o) => o.id === id);
  if (!obs) return <section><BackLink to="/app/observations" /><p role="alert">{t('obs.notFound')}</p></section>;
  return <Sheet obs={obs} parcelName={parcels.find((p) => p.id === obs.parcelId)?.name} crop={parcels.find((p) => p.id === obs.parcelId)?.crop} missionDate={missions.find((m) => m.id === obs.missionId)?.startedAt} />;
}

/** Observation précédente / suivante dans la liste telle que l'utilisateur l'a filtrée (même contexte, sans retour à la liste). */
function Neighbours({ obs }: { obs: Observation }) {
  const { t } = useI18n();
  const { observations, parcels } = useFarmerData();
  const list = filterObservations(observations, loadObsFilters(), parcels);
  const i = list.findIndex((o) => o.id === obs.id);
  if (i < 0 || list.length < 2) return null;
  const prev = list[i - 1], next = list[i + 1];
  return (
    <nav aria-label={t('obs.neighbours')} className="mb-4 flex flex-wrap items-center gap-2">
      {prev ? <Link className={linkBtn} to={`/app/observations/${prev.id}`}>← {t('obs.newer')}</Link> : <span />}
      <span className="text-sm">{t('obs.position.of', { n: i + 1, total: list.length })}</span>
      {next ? <Link className={linkBtn} to={`/app/observations/${next.id}`}>{t('obs.older')} →</Link> : <span />}
    </nav>
  );
}

function Sheet({ obs, parcelName, crop, missionDate }: { obs: Observation; parcelName?: string; crop?: string; missionDate?: string }) {
  const { t } = useI18n();
  const date = useFormatDate();
  const { observations } = useFarmerData();
  const symptom = t(`symptom.${obs.symptom}.name`);
  const zone = sameZone(obs, observations);
  const previous = zone[0];
  const assistant = useAssistant();
  const predicted = obs.predictedClass ? DISEASE_CLASSES.find((c) => c.slug === obs.predictedClass || c.modelClass === obs.predictedClass) : undefined;
  return (
    <section>
      <Neighbours obs={obs} />
      <PageHeader title={symptom} crumbs={[{ label: t('farmer.nav.observations'), to: '/app/observations' }, { label: symptom }]} action={<ObsStatusBadge status={obs.status} />} />
      {obs.simulated && <p role="note" className="mb-4 rounded-lg border-2 border-alert bg-orange-50 p-3 text-sm font-semibold">{t('obs.simulated')}</p>}

      <div className="grid items-start gap-4 lg:grid-cols-5 lg:gap-6">
      <figure className="lg:col-span-3">
        <ObservationImage obs={obs} />
        <figcaption className="mt-2 text-xs font-semibold text-forest-700">{t(obs.simulated ? 'obs.image.demo' : 'obs.image.analysed')}</figcaption>
      </figure>

      <div className={`${card} space-y-1 lg:col-span-2`}>
        <p>{t('obs.parcel', { name: parcelName ?? obs.parcelId })}{crop ? ` · ${crop}` : ''}</p>
        <p>{t('obs.date', { date: date(obs.createdAt) })}</p>
        {missionDate && <p><Link className="inline-flex min-h-11 items-center font-semibold text-forest-800 underline" to={`/app/missions/${obs.missionId}`}>{t('obs.mission', { date: date(missionDate) })}</Link></p>}
        <p className="font-semibold">{t('obs.confidence', { pct: Math.round(obs.confidence * 100) })}</p>
        <p className="text-sm">{t('obs.confidenceNote')}</p>
        <p className="text-sm">{obs.predictedClass ? t('obs.predicted', { name: predicted ? t(`ia.${predicted.slug}.name`) : obs.predictedClass }) : t('obs.predicted.none')}</p>
        <p className="text-sm">{t('obs.model', { version: obs.modelVersion })}</p>
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="button" className={linkBtn} onClick={() => assistant.ask('explain')}>{t('assistant.listenObs')}</button>
          <Link className={linkBtn} to={`/app/map?parcel=${obs.parcelId}`}>{t('mapPage.openField')}</Link>
        </div>
      </div>
      </div>

      <div className={`${card} mt-4`}>
        <h2 className="text-lg font-bold text-forest-900">{t('symptom.section.observed')}</h2>
        <p className="mt-1">{t(`symptom.${obs.symptom}.explanation`)}</p>
        <h2 className="mt-4 text-lg font-bold text-forest-900">{t('symptom.section.causes')}</h2>
        <ul className="mt-1 list-disc space-y-1 pl-6">
          {Array.from({ length: CAUSE_COUNT[obs.symptom] }, (_, i) => <li key={i}>{t(`symptom.${obs.symptom}.cause${i + 1}`)}</li>)}
        </ul>
        <h2 className="mt-4 text-lg font-bold text-forest-900">{t('symptom.section.diagnosis')}</h2>
        <p className="mt-1">{t('symptom.diagnosis.none')}</p>
        <p role="note" className="mt-3 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">{t('symptom.disclaimer')}</p>
      </div>

      <div className={`${card} mt-4`}>
        <h2 className="text-lg font-bold text-forest-900">{t('obs.position.title')}</h2>
        <div className="mt-1"><PositionNote obs={obs} /></div>
        {obs.position && <p className="mt-3 flex flex-wrap gap-2"><Link className={linkBtn} to={`/app/map?obs=${obs.id}`}>{t('obs.seeOnMap')}</Link><Link className={linkBtn} to={`/app/observations/${obs.id}/guide`}>{t('obs.guideMe')}</Link></p>}
      </div>

      <div className={`${card} mt-4`}>
        <h2 className="text-lg font-bold text-forest-900">{t('obs.zone.title')}</h2>
        {!previous ? <p className="mt-1">{t('obs.zone.none')}</p> : (
          <>
            <p className="mt-1 text-sm">{t('obs.zone.hint')}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <figure><figcaption className="mb-1 font-semibold">{t('obs.zone.before')} · {date(previous.createdAt)}</figcaption><ObservationImage obs={previous} /></figure>
              <figure><figcaption className="mb-1 font-semibold">{t('obs.zone.now')} · {date(obs.createdAt)}</figcaption><ObservationImage obs={obs} /></figure>
            </div>
            <ul className="mt-3 space-y-2">
              {zone.map((z) => (
                <li key={z.id}>
                  <Link to={`/app/observations/${z.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg px-2 hover:bg-leaf-100">
                    <span>{t(`symptom.${z.symptom}.name`)} · {date(z.createdAt)}</span><ObsStatusBadge status={z.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <FollowUps obs={obs} />
    </section>
  );
}

function FollowUps({ obs }: { obs: Observation }) {
  const { t } = useI18n();
  const api = useAdminApi();
  const date = useFormatDate();
  const { reload: reloadAll } = useFarmerData();
  const { data, error: loadError, reload } = useLoad(() => api.listFollowUps({ clientId: obs.clientId, observationId: obs.id }), [api, obs.id, obs.clientId]);
  const [panel, setPanel] = useState<Panel>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError(null); setSaved(false);
    try {
      await action();
      setSaved(true); setPanel(null); setText('');
      await Promise.all([reload(), reloadAll()]);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  const setStatus = (status: ObservationStatus) =>
    run(() => api.setObservationStatus({ observationId: obs.id, clientId: obs.clientId, status, kind: 'status_change' }));
  function submit(e: FormEvent) {
    e.preventDefault();
    if (panel === 'error') void run(() => api.setObservationStatus({ observationId: obs.id, clientId: obs.clientId, status: 'unconfirmed', kind: 'error_report', comment: text.trim() }));
    else if (panel === 'comment' || panel === 'intervention') void run(() => api.addFollowUp({ clientId: obs.clientId, observationId: obs.id, kind: panel, comment: text.trim() }));
  }
  const open = (p: Panel) => { setPanel(panel === p ? null : p); setText(''); setError(null); setSaved(false); };
  const items = [...(data ?? [])].sort((a: FollowUp, b: FollowUp) => a.createdAt.localeCompare(b.createdAt));

  return (
    <>
      <div className={`${card} mt-4`}>
        <h2 className="text-lg font-bold text-forest-900">{t('obs.timeline.title')}</h2>
        <ErrorBox error={loadError} />
        {items.length === 0 ? <p className="mt-1">{t('obs.timeline.empty')}</p> : (
          <ol className="mt-2 space-y-3 border-l-2 border-leaf-500 pl-4">
            {items.map((f) => (
              <li key={f.id}>
                <p className="text-sm">{date(f.createdAt)}</p>
                <p className="font-semibold">{t(`obs.timeline.kind.${f.kind}`)}</p>
                {f.statusTo && <p>{t('obs.timeline.statusTo', { status: t(`status.obs.${f.statusTo}`) })}</p>}
                {f.comment && <p>{f.comment}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className={`${card} mt-4`}>
        <h2 className="text-lg font-bold text-forest-900">{t('obs.actions.title')}</h2>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {FARMER_STATUSES.filter((s) => s !== 'unconfirmed').map((s) => (
            <button key={s} type="button" className={btnPrimary} disabled={busy || obs.status === s} aria-pressed={obs.status === s} onClick={() => void setStatus(s)}>
              {t(`obs.action.${s}`)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm">{t('obs.action.verifiedNote')}</p>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button type="button" className={btnSecondary} aria-expanded={panel === 'comment'} onClick={() => open('comment')}>{t('obs.action.comment')}</button>
          <button type="button" className={btnSecondary} aria-expanded={panel === 'intervention'} onClick={() => open('intervention')}>{t('obs.action.intervention')}</button>
          <button type="button" className={btnSecondary} aria-expanded={panel === 'error'} onClick={() => open('error')}>{t('obs.action.reportError')}</button>
        </div>
        {panel && (
          <form onSubmit={submit} className="mt-4 space-y-3" aria-label={t(panel === 'error' ? 'obs.action.reportError' : `obs.action.${panel}`)}>
            {panel === 'error' && <p className="text-sm">{t('obs.action.errorNote')}</p>}
            <Field label={t('obs.action.textLabel')} hint={panel === 'comment' ? undefined : t(panel === 'error' ? 'obs.action.errorHint' : 'obs.action.interventionHint')}>
              <textarea className={`${inputCls} min-h-24 py-2`} value={text} required={panel !== 'error'} maxLength={1000} onChange={(e) => setText(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <button type="submit" className={btnPrimary} disabled={busy}><BusyLabel busy={busy} busyText={t('common.saving')}>{t('obs.action.send')}</BusyLabel></button>
              <button type="button" className={btnSecondary} onClick={() => setPanel(null)}>{t('common.cancel')}</button>
            </div>
          </form>
        )}
        <div className="mt-3" aria-live="polite">
          <ErrorBox error={error} />
          {saved && <p role="status" className="font-semibold text-forest-800">{t('obs.action.done')}</p>}
        </div>
      </div>
    </>
  );
}
