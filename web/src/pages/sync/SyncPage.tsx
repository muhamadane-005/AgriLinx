import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { createDemoUploadTarget, type DemoUploadTarget } from '../../sync/demoTarget';
import type { Issue } from '../../sync/manifest';
import { packagesFromPicked, type MissionPackage } from '../../sync/package';
import { createSimulatedPackage, SIM_VARIANTS } from '../../sync/simulated';
import { runTransfer, TransferError } from '../../sync/transfer';
import { CHECK_ORDER, verifyPackage, type CheckStatus, type VerifyReport } from '../../sync/verify';
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon, SyncIcon } from '../../ui/icons';
import { Badge, btnPrimary, btnSecondary, card, ErrorBox, PageHeader, sectionTitle } from '../../ui/kit';

type TState = 'idle' | 'transferring' | 'paused' | 'interrupted' | 'validating' | 'done' | 'failed' | 'conflict' | 'rejected';
interface HistoryEntry { missionId: string; status: 'uploaded' | 'failed'; at: string; verified: number }

// Le « serveur » de démonstration vit le temps de la session (module), pour que les envois survivent à la navigation.
let demoTarget: DemoUploadTarget | null = null;
export const getDemoTarget = () => (demoTarget ??= createDemoUploadTarget({ chunkDelayMs: 80 }));

const mb = (n: number) => (n / 1048576).toFixed(1);
/** Taille lisible : Ko sous 1 Mo, Mo au-delà. */
const size = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${mb(n)} Mo`);
const utc = (iso: string) => `${new Date(iso).toISOString().replace('T', ' ').slice(0, 16)} UTC`;
const STATUS_STYLE: Record<CheckStatus, string> = {
  pending: 'text-forest-700', ok: 'text-forest-800', warn: 'text-amber-900', fail: 'text-critical', skipped: 'text-stone-500',
};
const STATUS_ICON: Record<CheckStatus, ReactNode> = {
  pending: <InfoIcon />, ok: <CheckIcon />, warn: <AlertIcon />, fail: <CloseIcon size={20} />, skipped: <InfoIcon />,
};

/** AgriLYNX Sync : importer les fichiers d'un vol, les vérifier, les envoyer de façon reprenable. Voir docs/SYNC.md. */
export function SyncPage() {
  const api = useAdminApi();
  const { t } = useI18n();
  const demo = api.mode === 'demo';
  const target = useMemo(() => (demo ? getDemoTarget() : null), [demo]);

  const [packages, setPackages] = useState<MissionPackage[]>([]);
  const [selected, setSelected] = useState(0);
  const [report, setReport] = useState<VerifyReport | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tstate, setTstate] = useState<TState>('idle');
  const [progress, setProgress] = useState({ sent: 0, total: 0 });
  const [serverIssues, setServerIssues] = useState<Issue[]>([]);
  const [cutNote, setCutNote] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(() => (target ? target.receipts().map((r) => ({ missionId: r.missionId, status: r.status, at: r.receivedAt, verified: r.verifiedFiles })) : []));
  const abort = useRef<AbortController | null>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const filesInput = useRef<HTMLInputElement>(null);

  const pkg = packages[selected];
  const issueText = (i: Issue) => t(`sync.issue.${i.code}`, i.params);

  // Vérification automatique dès qu'une mission est choisie ; un résultat périmé est ignoré.
  useEffect(() => {
    abort.current?.abort();
    setReport(null); setTstate('idle'); setProgress({ sent: 0, total: 0 }); setServerIssues([]); setCutNote(false);
    if (!pkg) return;
    const ctl = new AbortController(); let alive = true;
    (async () => {
      try {
        const [drones, parcels] = await Promise.all([api.listDrones(), api.listParcels()]);
        setError(null);
        await verifyPackage(pkg, { drones, parcels }, (r) => { if (alive) setReport(r); }, ctl.signal);
      } catch (e) { if (alive && !(e instanceof DOMException)) setError(e); }
    })();
    return () => { alive = false; ctl.abort(); };
  }, [pkg, api]);
  useEffect(() => () => abort.current?.abort(), []);

  const choose = (list: MissionPackage[]) => { setPackages(list); setSelected(0); setError(null); };
  const onPicked = (files: FileList | null) => { if (files && files.length) choose(packagesFromPicked(Array.from(files) as never)); };

  const start = async () => {
    if (!pkg || !report?.manifest || !target) return;
    const ctl = new AbortController(); abort.current = ctl;
    setTstate('transferring'); setServerIssues([]); setCutNote(false);
    try {
      const receipt = await runTransfer({
        pkg, manifest: report.manifest, target, signal: ctl.signal,
        onProgress: (p) => { setProgress({ sent: p.sentBytes, total: p.totalBytes }); if (p.sentBytes >= p.totalBytes) setTstate('validating'); },
      });
      setHistory((h) => [{ missionId: receipt.missionId, status: receipt.status, at: receipt.receivedAt, verified: receipt.verifiedFiles }, ...h.filter((x) => x.missionId !== receipt.missionId)]);
      setServerIssues(receipt.errors);
      setTstate(receipt.status === 'uploaded' ? 'done' : 'failed');
    } catch (e) {
      const code = e instanceof TransferError ? e.code : 'rejected';
      setTstate(code === 'aborted' ? 'paused' : code === 'network' ? 'interrupted' : code === 'conflict' ? 'conflict' : 'rejected');
    }
  };
  const pause = () => abort.current?.abort();
  const cut = () => { target?.injectNetworkFailures(5); setCutNote(true); };

  const busy = tstate === 'transferring' || tstate === 'validating';
  const canSend = !!target && !!report?.done && report.ok && !busy && tstate !== 'done' && tstate !== 'conflict';
  const pct = progress.total ? Math.round((progress.sent / progress.total) * 100) : 0;
  const pickLabel = (p: MissionPackage) => `${p.label} — ${t(`sync.origin.${p.origin}`)}`;

  return (
    <div>
      <PageHeader title={t('sync.title')} description={t('sync.lead')} crumbs={[{ label: t('sync.crumb') }]} />
      <p role="note" className={`mb-3 rounded-xl px-4 py-3 text-sm font-semibold ${demo ? 'bg-amber-100 text-amber-900' : 'bg-sky-50 text-sky-900'}`}>
        {demo ? t('sync.banner.demo') : t('sync.banner.production')}
      </p>
      <p className="mb-6 flex gap-2 rounded-xl bg-leaf-100 px-4 py-3 text-sm font-medium text-forest-900"><span className="shrink-0"><InfoIcon /></span>{t('sync.safe')}</p>

      <section aria-labelledby="sync-step1">
        <h2 id="sync-step1" className={`${sectionTitle} mb-3`}>{t('sync.step1')}</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          <div className={card}>
            <h3 className="font-bold text-forest-900">{t('sync.src.manual.title')}</h3>
            <p className="mt-1 text-sm text-forest-700">{t('sync.src.manual.body')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} onClick={() => folderInput.current?.click()}>{t('sync.src.manual.folder')}</button>
              <button type="button" className={btnSecondary} onClick={() => filesInput.current?.click()}>{t('sync.src.manual.files')}</button>
            </div>
            <input ref={folderInput} type="file" className="sr-only" tabIndex={-1} aria-label={t('sync.src.manual.folder')} multiple {...({ webkitdirectory: '' } as object)}
              onChange={(e) => { onPicked(e.target.files); e.target.value = ''; }} />
            <input ref={filesInput} type="file" className="sr-only" tabIndex={-1} aria-label={t('sync.src.manual.files')} multiple
              onChange={(e) => { onPicked(e.target.files); e.target.value = ''; }} />
          </div>
          <div className={`${card} border border-dashed border-earth-500/70 bg-white/60`}>
            <h3 className="font-bold text-forest-900">{t('sync.src.wifi.title')} <Badge>{t('sync.src.wifi.state')}</Badge></h3>
            <p className="mt-1 text-sm text-forest-700">{t('sync.src.wifi.body')}</p>
          </div>
          {demo && (
            <div className={card}>
              <h3 className="font-bold text-forest-900">{t('sync.src.sim.title')} <Badge tone="bg-amber-100 text-amber-900">{t('sync.origin.simulated')}</Badge></h3>
              <p className="mt-1 text-sm text-forest-700">{t('sync.src.sim.body')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {SIM_VARIANTS.map((v) => <button key={v} type="button" className={btnSecondary} onClick={() => choose([createSimulatedPackage(v)])}>{t(`sync.sim.${v}`)}</button>)}
              </div>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="sync-step2" className="mt-8">
        <h2 id="sync-step2" className={`${sectionTitle} mb-3`}>{t('sync.step2')}</h2>
        <ErrorBox error={error} />
        {!pkg && <p className="text-forest-700">{t('sync.empty')}</p>}
        {packages.length > 1 && (
          <div className="mb-3">
            <p className="mb-2 text-sm font-semibold">{t('sync.pick')}</p>
            <div className="flex flex-wrap gap-2">
              {packages.map((p, i) => <button key={p.label} type="button" aria-pressed={i === selected} className={`${btnSecondary} ${i === selected ? 'bg-leaf-100 ring-2 ring-forest-700' : ''}`} onClick={() => setSelected(i)}>{pickLabel(p)}</button>)}
            </div>
          </div>
        )}
        {pkg && (
          <div className="space-y-4" aria-busy={!report?.done}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold">{pkg.label}</h3>
              <Badge tone={pkg.origin === 'simulated' ? 'bg-amber-100 text-amber-900' : undefined}>{t(`sync.origin.${pkg.origin}`)}</Badge>
              {report && !report.done && <span role="status" className="text-sm text-forest-700">{t('sync.verifying')}</span>}
            </div>

            {report?.manifest && (
              <dl className={`${card} grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2`} aria-label={t('sync.manifest.title')}>
                {([
                  ['sync.manifest.mission', report.manifest.missionId], ['sync.manifest.drone', report.manifest.droneId],
                  ['sync.manifest.period', `${utc(report.manifest.startedAt)} → ${utc(report.manifest.endedAt)}`], ['sync.manifest.camera', report.manifest.camera.model],
                  ['sync.manifest.format', `${report.manifest.format} ${report.manifest.version}`],
                  ...(report.telemetry ? [['sync.manifest.points', String(report.telemetry.points)]] : []),
                ] as Array<[string, string]>).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-earth-300/50 py-1"><dt className="text-forest-700">{t(k)}</dt><dd className="break-all text-right font-semibold">{v}</dd></div>)}
              </dl>
            )}

            {report && (
              <div className="grid gap-4 lg:grid-cols-2">
                <section aria-labelledby="sync-checks" className={card}>
                  <h4 id="sync-checks" className="font-bold text-forest-900">{t('sync.checks.title')}</h4>
                  <ul className="mt-2 space-y-2">
                    {CHECK_ORDER.map((id) => {
                      const c = report.checks.find((x) => x.id === id)!;
                      return (
                        <li key={id} className={STATUS_STYLE[c.status]}>
                          <p className="flex items-start gap-2 font-semibold"><span aria-hidden="true" className="mt-0.5 shrink-0">{STATUS_ICON[c.status]}</span><span>{t(`sync.check.${id}`)} — {t(`sync.check.status.${c.status}`)}</span></p>
                          {c.issues.length > 0 && <ul className="ml-7 mt-1 list-disc space-y-0.5 pl-4 text-sm font-normal">{c.issues.map((i, k) => <li key={k}>{issueText(i)}</li>)}</ul>}
                        </li>
                      );
                    })}
                  </ul>
                </section>
                <section aria-labelledby="sync-files" className={card}>
                  <h4 id="sync-files" className="font-bold text-forest-900">{t('sync.files.title')}</h4>
                  <ul className="mt-2 space-y-3 text-sm">
                    {report.files.map((f) => (
                      <li key={f.path}>
                        <p className="flex flex-wrap items-baseline justify-between gap-2"><span className="break-all font-semibold">{f.path}</span><span className="text-forest-700">{size(f.expectedSize)}</span></p>
                        <p className={f.status === 'ok' ? 'text-forest-800' : f.status === 'pending' || f.status === 'hashing' ? 'text-forest-700' : 'font-semibold text-critical'}>{t(`sync.file.${f.status}`)}</p>
                        {f.status === 'hashing' && <progress className="mt-1 h-2 w-full accent-forest-700" max={f.expectedSize} value={f.hashed} aria-label={t('sync.file.hashing')} />}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            )}

            {report?.done && (
              <p role="status" className={`rounded-xl px-4 py-3 font-semibold ${!report.ok ? 'bg-red-50 text-critical' : report.checks.some((c) => c.status === 'warn') ? 'bg-amber-100 text-amber-900' : 'bg-leaf-100 text-forest-900'}`}>
                {!report.ok ? t('sync.verified.fail') : report.checks.some((c) => c.status === 'warn') ? t('sync.verified.warn') : t('sync.verified.ok')}
              </p>
            )}
          </div>
        )}
      </section>

      {pkg && report?.done && report.ok && (
        <section aria-labelledby="sync-step3" className="mt-8">
          <h2 id="sync-step3" className={`${sectionTitle} mb-3`}>{t('sync.step3')}</h2>
          {!target ? <p className="text-forest-700">{t('sync.banner.production')}</p> : (
            <div className={`${card} space-y-3`}>
              <div className="flex flex-wrap gap-2">
                {(tstate === 'idle' || tstate === 'failed' || tstate === 'rejected') && <button type="button" className={btnPrimary} disabled={!canSend} onClick={() => void start()}><SyncIcon />{tstate === 'idle' ? t('sync.send') : t('sync.retry')}</button>}
                {tstate === 'transferring' && <button type="button" className={btnSecondary} onClick={pause}>{t('sync.pause')}</button>}
                {(tstate === 'paused' || tstate === 'interrupted') && <button type="button" className={btnPrimary} onClick={() => void start()}><SyncIcon />{t('sync.resume')}</button>}
                {demo && tstate === 'transferring' && <button type="button" className={btnSecondary} onClick={cut}>{t('sync.cut')}</button>}
              </div>
              {cutNote && tstate === 'transferring' && <p className="text-sm text-amber-900">{t('sync.cut.done')}</p>}
              {tstate !== 'idle' && (
                <div>
                  <div role="progressbar" aria-label={t('sync.progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-3 w-full overflow-hidden rounded-full bg-leaf-100">
                    <div className="h-full bg-forest-700 transition-[width] duration-200" style={{ width: `${pct}%` }} />
                  </div>
                  <p role="status" className={`mt-2 text-sm font-semibold ${tstate === 'done' ? 'text-forest-800' : tstate === 'failed' || tstate === 'conflict' || tstate === 'rejected' || tstate === 'interrupted' ? 'text-critical' : 'text-forest-900'}`}>
                    {t(`sync.state.${tstate}`, { sent: mb(progress.sent), total: mb(progress.total) })}
                  </p>
                  {serverIssues.length > 0 && <ul className="ml-4 mt-1 list-disc text-sm text-critical">{serverIssues.map((i, k) => <li key={k}>{issueText(i)}</li>)}</ul>}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="sync-step4" className="mt-8">
        <h2 id="sync-step4" className={`${sectionTitle} mb-3`}>{t('sync.step4')}</h2>
        {history.length === 0 ? <p className="text-forest-700">{t('sync.history.empty')}</p> : (
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.missionId} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
                <div className="min-w-0"><p className="break-all font-semibold">{h.missionId}</p><p className="text-sm text-forest-700">{t('sync.history.verified', { n: h.verified })} · {t('sync.history.at', { time: utc(h.at).slice(11) })}</p></div>
                <Badge tone={h.status === 'uploaded' ? 'bg-leaf-100 text-forest-800' : 'bg-red-100 text-critical'}>{t(`status.mission.${h.status}`)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
