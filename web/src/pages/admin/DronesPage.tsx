import { useState, type FormEvent } from 'react';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import type { DroneAction } from '../../domain/droneRules';
import type { Client, Drone, DroneHistoryEntry, DroneStatus, Farm } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { DroneIcon, PlusIcon } from '../../ui/icons';
import {
  btnDanger, btnPrimary, btnSecondary, btnSm, BusyLabel, DataTable, EmptyState, ErrorBox, Field, formCard, inputCls, ListSkeleton, Loading, PageHeader, RequiredNote,
  SecretReveal, StatusBadge, useFormatDate,
} from '../../ui/kit';
import { useToast } from '../../ui/Toast';

type ActionKind = 'associate' | 'reassign' | 'suspend' | 'disassociate' | 'reactivate' | 'retire';

/** Actions proposées selon l'état — le serveur reste l'autorité (règles identiques côté Cloud Functions). */
const ACTIONS: Record<DroneStatus, ActionKind[]> = {
  in_stock: ['associate', 'suspend', 'retire'],
  sold: ['associate', 'suspend'],
  associated: ['reassign', 'disassociate', 'suspend'],
  suspended: ['reactivate', 'retire'],
  retired: [],
};

function RegisterForm({ onDone }: { onDone: (secret?: { id: string; secret: string }) => void }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const [serial, setSerial] = useState('');
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = await api.registerDrone({ manufacturerSerial: serial, model });
      onDone({ id: r.drone.id, secret: r.activationSecret });
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className={formCard}>
      <h2 className="text-lg font-bold text-forest-900 col-span-full">{t('drones.register')}</h2>
      <Field label={t('drones.field.serial')} required><input className={inputCls} required autoFocus value={serial} onChange={(e) => setSerial(e.target.value)} /></Field>
      <Field label={t('drones.field.model')} required><input className={inputCls} required value={model} onChange={(e) => setModel(e.target.value)} /></Field>
      <RequiredNote />
      <div className="col-span-full"><ErrorBox error={error} /></div>
      <div className="flex flex-wrap gap-2 col-span-full">
        <button type="submit" disabled={busy} className={btnPrimary}><BusyLabel busy={busy} busyText={t('common.saving')}>{t('common.save')}</BusyLabel></button>
        <button type="button" className={btnSecondary} onClick={() => onDone()}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

function ActionForm({ drone, kind, clients, farms, onDone }: {
  drone: Drone; kind: ActionKind; clients: Client[]; farms: Farm[]; onDone: (changed: boolean) => void;
}) {
  const api = useAdminApi();
  const { t } = useI18n();
  const [clientId, setClientId] = useState('');
  const [farmId, setFarmId] = useState('');
  const [secret, setSecret] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const ownerFarms = farms.filter((f) => f.clientId === clientId);
  const owns = kind === 'associate' || kind === 'reassign';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    let action: DroneAction;
    switch (kind) {
      case 'associate': case 'reassign': action = { type: kind, clientId, farmId }; break;
      case 'suspend': action = { type: 'suspend', reason }; break;
      default: action = { type: kind };
    }
    try { await api.droneAction(drone.id, action, owns ? secret : undefined); onDone(true); }
    catch (err) { setError(err); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-4 rounded-xl bg-white p-4 ring-1 ring-forest-900/10 sm:grid-cols-2 lg:grid-cols-3">
      <h3 className="font-bold col-span-full">{t(`drones.action.${kind}`)} — {drone.id}</h3>
      {owns && (
        <>
          <Field label={t('drones.field.client')} required>
            <select className={inputCls} required value={clientId} onChange={(e) => { setClientId(e.target.value); setFarmId(''); }}>
              <option value="">{t('common.choose')}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} — {c.farmName}</option>)}
            </select>
          </Field>
          <Field label={t('drones.field.farm')} required>
            <select className={inputCls} required value={farmId} onChange={(e) => setFarmId(e.target.value)} disabled={!clientId}>
              <option value="">{t('common.choose')}</option>
              {ownerFarms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </Field>
          {clientId && ownerFarms.length === 0 && <p className="text-sm text-critical col-span-full">{t('drones.noFarmForClient')}</p>}
          <div className="col-span-full">
            <Field label={t('drones.field.secret')} required hint={t('drones.field.secretHint')}>
              <input className={`${inputCls} font-mono`} required autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />
            </Field>
          </div>
        </>
      )}
      {kind === 'suspend' && (
        <div className="col-span-full"><Field label={t('drones.field.reason')} required><input className={inputCls} required value={reason} onChange={(e) => setReason(e.target.value)} /></Field></div>
      )}
      {(owns || kind === 'suspend') && <RequiredNote />}
      <div className="col-span-full"><ErrorBox error={error} /></div>
      <div className="flex gap-2 col-span-full">
        <button type="submit" disabled={busy} className={btnPrimary}>
          <BusyLabel busy={busy} busyText={t('common.saving')}>{t('common.confirm')}</BusyLabel>
        </button>
        <button type="button" className={btnSecondary} onClick={() => onDone(false)}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

function History({ droneId }: { droneId: string }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const fmt = useFormatDate();
  const { data, error, loading } = useLoad<DroneHistoryEntry[]>(() => api.droneHistory(droneId), [api, droneId]);
  const label = (a: DroneHistoryEntry['action']) => (a === 'registered' ? t('drones.history.registered') : t(`drones.action.${a}`));
  return (
    <div className="mt-3 rounded-xl bg-white p-4 ring-1 ring-forest-900/10">
      <h3 className="font-bold">{t('drones.history.title')}</h3>
      {loading && <Loading />}
      <ErrorBox error={error} />
      {data && data.length === 0 && <p className="text-sm">{t('drones.history.empty')}</p>}
      <ul className="mt-2 space-y-1 text-sm">
        {data?.map((h, i) => (
          <li key={i}>{t('drones.history.line', { date: fmt(h.at), action: label(h.action) })}{h.note ? ` — ${h.note}` : ''}
            {h.to.clientId ? ` → ${h.to.clientId}` : ''}</li>
        ))}
      </ul>
    </div>
  );
}

export function DronesPage() {
  const api = useAdminApi();
  const { t } = useI18n();
  const fmt = useFormatDate();
  const { data, error, loading, reload } = useLoad(async () => ({
    drones: await api.listDrones(), clients: await api.listClients(), farms: await api.listFarms(),
  }), [api]);
  const [registering, setRegistering] = useState(false);
  const [revealed, setRevealed] = useState<{ id: string; secret: string } | null>(null);
  const [panel, setPanel] = useState<{ id: string; kind: ActionKind | 'history' } | null>(null);
  const toast = useToast();
  // Retrait du service et dissociation : irréversibles ou lourdes de conséquences → confirmation dédiée.
  const [confirm, setConfirm] = useState<{ drone: Drone; kind: 'retire' | 'disassociate' } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<unknown>(null);
  async function runConfirmed() {
    if (!confirm) return;
    setConfirmBusy(true); setConfirmError(null);
    try {
      await api.droneAction(confirm.drone.id, { type: confirm.kind });
      toast.success(t('toast.drone.action', { id: confirm.drone.id }));
      setConfirm(null); void reload();
    } catch (err) { setConfirmError(err); } finally { setConfirmBusy(false); }
  }

  const ownerName = (c?: string) => { const x = data?.clients.find((k) => k.id === c); return x ? `${x.firstName} ${x.lastName}`.trim() : t('drones.noOwner'); };

  return (
    <div>
      <PageHeader title={t('drones.title')} description={data ? t('list.count', { count: data.drones.length }) : undefined}
        action={!registering && <button type="button" className={btnPrimary} onClick={() => setRegistering(true)}><PlusIcon />{t('drones.register')}</button>} />

      {revealed && (
        <div className="mb-5">
          <SecretReveal title={`${t('drones.secret.title')} (${revealed.id})`} warning={t('drones.secret.warning')}
            value={revealed.secret} doneLabel={t('drones.secret.done')} onDone={() => setRevealed(null)} />
        </div>
      )}
      {registering && <RegisterForm onDone={(s) => { setRegistering(false); if (s) { setRevealed(s); toast.success(t('toast.drone.registered', { id: s.id })); void reload(); } }} />}

      {loading && !data && <ListSkeleton />}
      <ErrorBox error={error} onRetry={() => void reload()} />
      {data && data.drones.length === 0 && <EmptyState icon={<DroneIcon />} title={t('drones.empty')} hint={t('drones.emptyHint')} />}
      {data && data.drones.length > 0 && (
        <DataTable caption={t('drones.title')} rows={data.drones} rowKey={(d) => d.id} actionsLabel={t('table.actions')}
          columns={[
            { key: 'id', header: t('table.drone'), primary: true, cell: (d) => <span className="inline-flex flex-wrap items-center gap-2"><span className="font-bold">{d.agrilynxId}</span><StatusBadge kind="drone" status={d.status} /></span> },
            { key: 'model', header: t('table.model'), cell: (d) => <>{d.model}<span className="block text-xs text-forest-700">{t('drones.serial', { serial: d.manufacturerSerial })}</span></> },
            { key: 'owner', header: t('table.owner'), cell: (d) => (d.clientId ? ownerName(d.clientId) : <span className="text-forest-700">{t('drones.noOwner')}</span>) },
            { key: 'sync', header: t('table.lastSync'), hideBelow: 'lg', cell: (d) => (d.lastSyncAt ? fmt(d.lastSyncAt) : <span className="text-forest-700">{t('common.never')}</span>) },
          ]}
          actions={(d) => (
            <>
              {ACTIONS[d.status].map((k) => (
                <button key={k} type="button" className={`${k === 'retire' || k === 'disassociate' ? btnDanger : btnSecondary} ${btnSm}`}
                  onClick={() => { if (k === 'retire' || k === 'disassociate') { setPanel(null); setConfirmError(null); setConfirm({ drone: d, kind: k }); } else setPanel({ id: d.id, kind: k }); }}>{t(`drones.action.${k}`)}</button>
              ))}
              <button type="button" className={`${btnSecondary} ${btnSm}`} onClick={() => setPanel(panel?.id === d.id && panel.kind === 'history' ? null : { id: d.id, kind: 'history' })}>
                {t('drones.action.history')}
              </button>
            </>
          )}
          expanded={(d) => (panel?.id === d.id ? (
            panel.kind === 'history' ? <History droneId={d.id} /> : (
              <ActionForm drone={d} kind={panel.kind} clients={data.clients} farms={data.farms}
                onDone={(changed) => { setPanel(null); if (changed) { toast.success(t('toast.drone.action', { id: d.id })); void reload(); } }} />
            )
          ) : null)} />
      )}
      <ConfirmDialog open={!!confirm} busy={confirmBusy} error={confirmError}
        title={confirm ? `${t(`drones.action.${confirm.kind}`)} — ${confirm.drone.id}` : ''}
        message={confirm ? t(confirm.kind === 'retire' ? 'drones.confirm.retire' : 'drones.confirm.disassociate') : ''}
        confirmLabel={confirm ? t(`drones.action.${confirm.kind}`) : ''}
        onConfirm={() => void runConfirmed()} onCancel={() => setConfirm(null)} />
    </div>
  );
}
