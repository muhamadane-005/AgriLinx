import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ClientForm, EMPTY_CLIENT } from '../../components/ClientForm';
import { FarmForm } from '../../components/FarmForm';
import { DroneConfigForm } from '../../components/DroneConfigForm';
import { ParcelEditor } from '../../components/ParcelEditor';
import { useAdminApi } from '../../data/AdminApiProvider';
import type { AdminApi } from '../../data/types';
import { useLoad } from '../../data/useLoad';
import { canCreateRole } from '../../domain/permissions';
import type { Client, Drone, Farm, Installation, Parcel } from '../../domain/types';
import { useAuth } from '../../auth/AuthProvider';
import { openRing } from '../../geo/types';
import { useI18n } from '../../i18n/I18nProvider';
import { LOCALES } from '../../i18n/types';
import { LazyMap } from '../../map/LazyMap';
import { useFormat } from '../../ui/format';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { CheckIcon } from '../../ui/icons';
import { btnDanger, btnPrimary, btnSecondary, BusyLabel, card, ErrorBox, Field, inputCls, ListSkeleton, PageHeader, RequiredNote, SecretReveal, StatusBadge } from '../../ui/kit';
import { useToast } from '../../ui/Toast';

interface Ctx {
  client: Client; farm: Farm | undefined; parcels: Parcel[]; drone: Drone | undefined; installation: Installation | null;
}
type StepId = 1 | 2 | 3 | 4 | 5;
const STEPS: StepId[] = [1, 2, 3, 4, 5];

async function loadContext(api: AdminApi, clientId: string): Promise<Ctx> {
  const [clients, farms, parcels, drones, installation] = await Promise.all([
    api.listClients(), api.listFarms(), api.listParcels({ clientId }), api.listDrones(), api.getInstallation(clientId),
  ]);
  const client = clients.find((c) => c.id === clientId);
  if (!client) throw Object.assign(new Error('not_found'), { code: 'not_found' });
  const farm = farms.find((f) => f.clientId === clientId);
  return { client, farm, parcels: parcels.filter((p) => !farm || p.farmId === farm.id), drone: drones.find((d) => d.clientId === clientId && d.status === 'associated'), installation };
}

/** Une étape est « faite » d'après les données ENREGISTRÉES, pas d'après l'état de l'écran : l'assistant est reprenable. */
function doneMap(c: Ctx): Record<StepId, boolean> {
  return {
    1: true,
    2: !!c.farm,
    3: c.parcels.length > 0,
    4: !!c.drone && !!c.farm && c.drone.farmId === c.farm.id,
    5: c.installation?.status === 'completed',
  };
}

export function InstallWizard() {
  const { clientId } = useParams();
  const isNew = !clientId || clientId === 'new';
  return isNew ? <NewClientStep /> : <Wizard clientId={clientId} />;
}

function NewClientStep() {
  const { t } = useI18n();
  const navigate = useNavigate();
  return (
    <div>
      <PageHeader title={t('wizard.title')} crumbs={[{ label: t('tech.title'), to: '/tech' }, { label: t('wizard.title') }]} description={`${t('wizard.progress', { n: 1, total: STEPS.length })} — ${t('wizard.step.1')}`} />
      <ClientForm initial={{ ...EMPTY_CLIENT, status: 'configuring' }} onDone={(saved) => navigate(saved ? `/tech/install/${saved.id}?step=2` : '/tech')} />
    </div>
  );
}

function Wizard({ clientId }: { clientId: string }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const { data, error, loading, reload } = useLoad(() => loadContext(api, clientId), [api, clientId]);

  const opening = useRef<StepId | null>(null);
  const done = useMemo(() => (data ? doneMap(data) : null), [data]);
  if (loading && !data) return <ListSkeleton rows={2} />;
  if (error || !data || !done) return <div><PageHeader title={t('wizard.title')} crumbs={[{ label: t('tech.title'), to: '/tech' }, { label: t('wizard.title') }]} /><ErrorBox error={error} onRetry={() => void reload()} /></div>;

  // À l'ouverture, on reprend à la première étape incomplète, puis l'étape reste FIXE : enregistrer une
  // parcelle ne doit pas faire sauter le technicien à l'étape suivante (il peut en ajouter d'autres).
  if (opening.current === null) opening.current = (STEPS.find((s) => !done[s]) ?? 5) as StepId;
  const requested = Number(params.get('step'));
  const step = (STEPS.includes(requested as StepId) ? requested : opening.current) as StepId;
  const go = (s: StepId) => setParams({ step: String(s) }, { replace: true });
  // On ne saute pas d'étape : chaque étape exige les précédentes.
  const reachable = (s: StepId) => STEPS.filter((x) => x < s).every((x) => done[x]);

  return (
    <div>
      <PageHeader title={t('wizard.title')}
        crumbs={[{ label: t('tech.title'), to: '/tech' }, { label: `${data.client.firstName} ${data.client.lastName}`.trim() || data.client.farmName }]}
        description={<>{data.client.firstName} {data.client.lastName} — {data.client.farmName} <StatusBadge kind="client" status={data.client.status} /></>} />

      <div className="mb-6 rounded-2xl bg-white p-4 shadow-card ring-1 ring-forest-900/10 lg:p-5">
        <p className="text-sm font-semibold text-forest-800">{t('wizard.progress', { n: step, total: STEPS.length })}</p>
        <div className="mt-1.5 h-2 rounded-full bg-leaf-100" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step} aria-label={t('wizard.progress', { n: step, total: STEPS.length })}>
          <div className="h-2 rounded-full bg-leaf-500 transition-[width] duration-500" style={{ width: `${(step / STEPS.length) * 100}%` }} />
        </div>
        <ol className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-5" aria-label={t('wizard.steps')}>
          {STEPS.map((s) => (
            <li key={s}>
              <button type="button" disabled={!reachable(s)} aria-current={step === s ? 'step' : undefined} onClick={() => go(s)}
                className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold transition disabled:opacity-40 ${step === s ? 'bg-forest-800 text-white shadow-sm' : 'bg-canvas ring-1 ring-forest-900/10 hover:bg-leaf-100'}`}>
                <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${step === s ? 'bg-white/20' : done[s] ? 'bg-leaf-500 text-white' : 'bg-forest-900/10'}`}>{done[s] ? '✓' : s}</span>
                <span className="sr-only">{done[s] ? '✓ ' : ''}{s}. </span>
                <span className="truncate">{t(`wizard.step.${s}`)}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      {step === 1 && <StepClient ctx={data} onNext={() => go(2)} reload={reload} />}
      {step === 2 && <StepFarm ctx={data} onNext={() => go(3)} reload={reload} />}
      {step === 3 && <StepParcels ctx={data} onNext={() => go(4)} reload={reload} />}
      {step === 4 && <StepDrone ctx={data} onNext={() => go(5)} reload={reload} />}
      {step === 5 && <StepSummary ctx={data} done={done} reload={reload} />}
    </div>
  );
}

/* ---------- Étape 1 : client et compte agriculteur ---------- */
function StepClient({ ctx, onNext, reload }: { ctx: Ctx; onNext: () => void; reload: () => Promise<void> }) {
  const api = useAdminApi();
  const { user } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [password, setPassword] = useState<string | null>(null);
  const { data: users, reload: reloadUsers } = useLoad(() => api.listUsers(), [api]);
  const account = users?.find((u) => u.clientId === ctx.client.id);
  const canCreate = !!user && canCreateRole({ uid: user.uid, role: user.role }, 'farmer');

  async function createAccount() {
    setBusy(true); setError(null);
    try {
      const r = await api.createUser({ email, displayName: `${ctx.client.firstName} ${ctx.client.lastName}`.trim() || ctx.client.farmName, role: 'farmer', clientId: ctx.client.id, locale: ctx.client.preferredLocale });
      setPassword(r.temporaryPassword); setEmail(''); await reloadUsers();
      toast.success(t('toast.user.created', { name: ctx.client.firstName || ctx.client.farmName }));
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  const c = ctx.client;
  return (
    <div className="space-y-4">
      {editing ? (
        <ClientForm id={c.id} initial={{ firstName: c.firstName, lastName: c.lastName, farmName: c.farmName, phone: c.phone, locality: c.locality, region: c.region, preferredLocale: c.preferredLocale, acquiredAt: c.acquiredAt, technicianId: c.technicianId, status: c.status }}
          onDone={(saved) => { setEditing(false); if (saved) { toast.success(t('toast.client.saved')); void reload(); } }} />
      ) : (
        <div className={card}>
          <p className="font-bold">{c.firstName} {c.lastName}</p>
          <p>{c.farmName} · {[c.locality, c.region === 'other' ? t('clients.region.other') : c.region].filter(Boolean).join(', ')} · {c.phone}</p>
          <p className="text-sm">{t('wizard.check.language')} : {LOCALES.find((l) => l.code === (c.preferredLocale ?? 'fr'))?.nativeName}</p>
          <button type="button" className={`${btnSecondary} mt-2`} onClick={() => setEditing(true)}>{t('common.edit')}</button>
        </div>
      )}
      <div className={card}>
        <h2 className="font-bold">{t('wizard.account.title')}</h2>
        {account ? <p>{t('wizard.account.exists', { email: account.email })}</p> : canCreate ? (
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="min-w-60 flex-1"><Field label={t('users.field.email')}><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field></div>
            <button type="button" className={btnSecondary} disabled={busy || !email} onClick={() => void createAccount()}><BusyLabel busy={busy} busyText={t('common.saving')}>{t('wizard.account.create')}</BusyLabel></button>
          </div>
        ) : <p>{t('wizard.account.noRight')}</p>}
        <ErrorBox error={error} />
        {password && (
          <div className="mt-3"><SecretReveal title={t('users.password.title')} warning={t('users.password.warning', { name: c.firstName || c.farmName })} value={password}
            doneLabel={t('users.password.done')} onDone={() => setPassword(null)} /></div>
        )}
      </div>
      <button type="button" className={btnPrimary} onClick={onNext}>{t('wizard.next')}</button>
    </div>
  );
}

/* ---------- Étape 2 : exploitation ---------- */
function StepFarm({ ctx, onNext, reload }: { ctx: Ctx; onNext: () => void; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const toast = useToast();
  const c = ctx.client;
  return (
    <div className="space-y-4">
      <FarmForm key={ctx.farm?.id ?? 'new'} lockClient id={ctx.farm?.id}
        initial={ctx.farm ? { clientId: c.id, name: ctx.farm.name, ownerName: ctx.farm.ownerName, locality: ctx.farm.locality, description: ctx.farm.description, center: ctx.farm.center }
          : { clientId: c.id, name: c.farmName, ownerName: `${c.firstName} ${c.lastName}`.trim(), locality: c.locality }}
        onDone={(saved) => { if (saved) toast.success(t('toast.farm.saved')); void reload().then(() => { if (saved) onNext(); }); }} />
      {ctx.farm && <button type="button" className={btnPrimary} onClick={onNext}>{t('wizard.next')}</button>}
    </div>
  );
}

/* ---------- Étape 3 : parcelles ---------- */
function StepParcels({ ctx, onNext, reload }: { ctx: Ctx; onNext: () => void; reload: () => Promise<void> }) {
  const api = useAdminApi();
  const { user } = useAuth();
  const { t } = useI18n();
  const f = useFormat();
  const toast = useToast();
  const [editing, setEditing] = useState<{ existing?: Parcel } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [toDelete, setToDelete] = useState<Parcel | null>(null);
  const [deleting, setDeleting] = useState(false);
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const farm = ctx.farm!;

  async function remove(p: Parcel) {
    setError(null); setDeleting(true);
    try { await api.deleteParcel(p.id); toast.success(t('toast.parcel.deleted', { name: p.name })); await reload(); } catch (e) { setError(e); } finally { setDeleting(false); setToDelete(null); }
  }
  const total = ctx.parcels.reduce((s, p) => s + p.areaSquareMeters, 0);
  return (
    <div className="space-y-4">
      {editing ? (
        <ParcelEditor clientId={ctx.client.id} farmId={farm.id} existing={editing.existing} others={ctx.parcels}
          onDone={(saved) => { setEditing(null); if (saved) { toast.success(t('toast.parcel.saved')); void reload(); } }} />
      ) : (
        <>
          <ErrorBox error={error} />
          {ctx.parcels.length === 0 ? <p>{t('wizard.parcels.none')}</p> : (
            <>
              <LazyMap ring={[]} others={ctx.parcels.map((p) => openRing(p.ring))} />
              <ul className="space-y-2">
                {ctx.parcels.map((p) => (
                  <li key={p.id} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
                    <div>
                      <p className="font-bold">{p.name} — {p.crop}{p.variety ? ` (${p.variety})` : ''}</p>
                      <p className="text-sm">{f.area(p.areaSquareMeters)} · {t(`parcel.method.${p.surveyMethod}`)}
                        {p.surveyAccuracyMeters !== undefined ? ` · ${t('parcel.accuracy', { value: f.num(p.surveyAccuracyMeters, 1) })}` : ''}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" className={btnSecondary} onClick={() => setEditing({ existing: p })}>{t('common.edit')}</button>
                      {isAdmin && <button type="button" className={btnDanger} onClick={() => setToDelete(p)}>{t('wizard.parcels.delete')}</button>}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="font-medium">{t('wizard.parcels.total', { n: ctx.parcels.length, area: f.area(total) })}</p>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnSecondary} onClick={() => setEditing({})}>{t('wizard.parcels.add')}</button>
            {ctx.parcels.length > 0 && <button type="button" className={btnPrimary} onClick={onNext}>{t('wizard.next')}</button>}
          </div>
        </>
      )}
      <ConfirmDialog open={!!toDelete} busy={deleting} title={t('wizard.parcels.deleteTitle')}
        message={toDelete ? t('wizard.parcels.deleteBody', { name: toDelete.name }) : ''} confirmLabel={t('wizard.parcels.delete')}
        onConfirm={() => toDelete && void remove(toDelete)} onCancel={() => setToDelete(null)} />
    </div>
  );
}

/* ---------- Étape 4 : drone ---------- */
function StepDrone({ ctx, onNext, reload }: { ctx: Ctx; onNext: () => void; reload: () => Promise<void> }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const toast = useToast();
  const { data: drones } = useLoad(() => api.listDrones(), [api]);
  const [droneId, setDroneId] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const available = (drones ?? []).filter((d) => d.status === 'in_stock' || d.status === 'sold');
  const farm = ctx.farm!;

  async function associate() {
    setBusy(true); setError(null);
    try { await api.droneAction(droneId, { type: 'associate', clientId: ctx.client.id, farmId: farm.id }, secret); setSecret(''); toast.success(t('toast.drone.action', { id: droneId })); await reload(); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }
  const d = ctx.drone;
  return (
    <div className="space-y-4">
      {d ? (
        <div className={card}>
          <p className="font-bold">{d.agrilynxId} <StatusBadge kind="drone" status={d.status} /></p>
          <p>{d.model} · {t('drones.serial', { serial: d.manufacturerSerial })}</p>
          <p className="text-sm text-forest-700">{t('wizard.drone.verified')}</p>
        </div>
      ) : (
        <div className={`${card} grid gap-3 sm:grid-cols-2`}>
          <h2 className="font-bold col-span-full">{t('wizard.drone.associate')}</h2>
          <Field label={t('wizard.drone.pick')} required>
            <select className={inputCls} value={droneId} onChange={(e) => setDroneId(e.target.value)}>
              <option value="">{t('common.choose')}</option>
              {available.map((x) => <option key={x.id} value={x.id}>{x.agrilynxId} — {x.model} ({x.manufacturerSerial})</option>)}
            </select>
          </Field>
          <Field label={t('drones.field.secret')} required hint={t('drones.field.secretHint')}>
            <input className={`${inputCls} font-mono`} autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />
          </Field>
          <RequiredNote />
          {available.length === 0 && drones && <p className="text-sm text-critical col-span-full">{t('wizard.drone.noneAvailable')}</p>}
          <div className="col-span-full"><ErrorBox error={error} /></div>
          <div className="col-span-full"><button type="button" className={btnPrimary} disabled={busy || !droneId || !secret} onClick={() => void associate()}><BusyLabel busy={busy} busyText={t('common.saving')}>{t('drones.action.associate')}</BusyLabel></button></div>
        </div>
      )}
      {d && <DroneConfigForm key={d.id} drone={d} onSaved={() => void reload()} />}
      <div role="note" className="rounded-xl border-2 border-dashed border-earth-500 bg-white p-4">
        <h2 className="font-bold">{t('wizard.sync.title')}</h2>
        <p>{t('wizard.sync.body')}</p>
      </div>
      {d && <button type="button" className={btnPrimary} onClick={onNext}>{t('wizard.next')}</button>}
    </div>
  );
}

/* ---------- Étape 5 : récapitulatif et validation ---------- */
function StepSummary({ ctx, done, reload }: { ctx: Ctx; done: Record<StepId, boolean>; reload: () => Promise<void> }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const toast = useToast();
  const f = useFormat();
  const [confirming, setConfirming] = useState(false);
  const [ack, setAck] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ready = done[1] && done[2] && done[3] && done[4];
  const total = ctx.parcels.reduce((s, p) => s + p.areaSquareMeters, 0);

  async function finalize() {
    setBusy(true); setError(null);
    try { await api.finalizeInstallation({ clientId: ctx.client.id, farmId: ctx.farm!.id, syncNotTestedAcknowledged: ack, notes }); toast.success(t('toast.install.done')); setConfirming(false); await reload(); }
    catch (e) { setError(e); setConfirming(false); } finally { setBusy(false); }
  }

  const rows: Array<[string, boolean, string]> = [
    [t('wizard.check.client'), done[1], `${ctx.client.firstName} ${ctx.client.lastName}`],
    [t('wizard.check.farm'), done[2], ctx.farm?.name ?? ''],
    [t('wizard.check.parcels'), done[3], t('wizard.parcels.total', { n: ctx.parcels.length, area: f.area(total) })],
    [t('wizard.check.drone'), done[4], ctx.drone ? `${ctx.drone.agrilynxId} · ${ctx.drone.model}` : ''],
  ];
  const cfg = ctx.drone?.config;

  if (ctx.installation) {
    return (
      <div className={`${card} space-y-3`}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-forest-800"><CheckIcon />{t('wizard.done.title')}</h2>
        <p>{t('wizard.done.body')}</p>
        <Link className={`${btnPrimary} inline-flex items-center`} to={`/tech/report/${ctx.client.id}`}>{t('tech.report')}</Link>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <ul className={`${card} space-y-2`}>
        {rows.map(([label, ok, detail]) => (
          <li key={label} className="flex flex-wrap gap-2"><span aria-hidden="true">{ok ? '✓' : '✕'}</span><strong>{label}</strong><span>{detail}</span>
            <span className="sr-only">{ok ? t('wizard.check.ok') : t('wizard.check.missing')}</span></li>
        ))}
        {ctx.drone && (
          <li className="flex flex-wrap gap-2"><span aria-hidden="true">{cfg ? '✓' : '○'}</span><strong>{t('wizard.check.droneConfig')}</strong>
            <span>{cfg ? [cfg.camera, cfg.gpsModule, cfg.configStatus ? t(`drone.configStatus.${cfg.configStatus}`) : ''].filter(Boolean).join(' · ') : t('drone.config.none')}</span></li>
        )}
        <li className="flex gap-2"><span aria-hidden="true">⚠</span><strong>{t('wizard.sync.title')}</strong><span>{t('wizard.sync.status')}</span></li>
      </ul>
      <Field label={t('wizard.notes')}><textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <label className="flex items-start gap-2 font-medium">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={ack} onChange={(e) => setAck(e.target.checked)} />
        {t('wizard.sync.ack')}
      </label>
      <ErrorBox error={error} />
      <button type="button" className={btnPrimary} disabled={!ready || !ack || busy} onClick={() => setConfirming(true)}>{t('wizard.finalize')}</button>
      {(!ready || !ack) && <p className="text-sm text-forest-700">{t(!ready ? 'wizard.finalize.needSteps' : 'wizard.finalize.needAck')}</p>}
      <ConfirmDialog open={confirming} busy={busy} tone="default" title={t('wizard.finalize.confirmTitle')} message={t('wizard.finalize.confirmBody')}
        confirmLabel={t('wizard.finalize')} onConfirm={() => void finalize()} onCancel={() => setConfirming(false)} />
    </div>
  );
}
