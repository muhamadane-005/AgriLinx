import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClientForm, EMPTY_CLIENT } from '../../components/ClientForm';
import { useAdminApi } from '../../data/AdminApiProvider';
import type { ClientInput } from '../../data/types';
import { useLoad } from '../../data/useLoad';
import { CLIENT_STATUSES } from '../../domain/clientStatus';
import { useI18n } from '../../i18n/I18nProvider';
import { ClientsIcon, PlusIcon } from '../../ui/icons';
import { btnPrimary, btnSecondary, btnSm, DataTable, EmptyState, ErrorBox, inputCls, ListSkeleton, PageHeader, StatusBadge, toolbar } from '../../ui/kit';
import { useToast } from '../../ui/Toast';

export function ClientsPage() {
  const api = useAdminApi();
  const { t } = useI18n();
  const toast = useToast();
  const { data: clients, error, loading, reload } = useLoad(() => api.listClients(), [api]);
  const [editing, setEditing] = useState<{ id?: string; initial: ClientInput } | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');

  const shown = useMemo(() => (clients ?? []).filter((c) => {
    const hay = `${c.firstName} ${c.lastName} ${c.farmName} ${c.locality}`.toLowerCase();
    return hay.includes(q.trim().toLowerCase()) && (!status || c.status === status);
  }), [clients, q, status]);
  const filtered = q.trim() !== '' || status !== '';
  const newBtn = <button type="button" className={btnPrimary} onClick={() => setEditing({ initial: EMPTY_CLIENT })}><PlusIcon />{t('clients.new')}</button>;

  return (
    <div>
      <PageHeader title={t('clients.title')} description={clients ? t('list.count', { count: clients.length }) : undefined} action={!editing && newBtn} />
      {editing && (
        <ClientForm key={editing.id ?? 'new'} {...editing}
          onDone={(saved) => { setEditing(null); if (saved) { toast.success(t('toast.client.saved')); void reload(); } }} />
      )}

      <div className={toolbar}>
        <label className="min-w-48 max-w-md flex-1"><span className="sr-only">{t('common.search')}</span>
          <input className={inputCls} type="search" placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label><span className="sr-only">{t('clients.field.status')}</span>
          <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('common.all')}</option>
            {CLIENT_STATUSES.map((s) => <option key={s} value={s}>{t(`status.client.${s}`)}</option>)}
          </select></label>
      </div>

      {loading && !clients && <ListSkeleton />}
      <ErrorBox error={error} onRetry={() => void reload()} />
      {clients && shown.length === 0 && (clients.length === 0
        ? <EmptyState icon={<ClientsIcon />} title={t('clients.empty')} hint={t('clients.emptyHint')} action={!editing && newBtn} />
        : <EmptyState title={t('list.noMatch')} hint={t('list.noMatchHint')} action={filtered ? <button type="button" className={btnSecondary} onClick={() => { setQ(''); setStatus(''); }}>{t('list.clear')}</button> : undefined} />)}
      {shown.length > 0 && (
        <DataTable caption={t('clients.title')} rows={shown} rowKey={(c) => c.id} actionsLabel={t('table.actions')}
          columns={[
            { key: 'client', header: t('table.client'), primary: true, cell: (c) => <><span className="font-bold">{c.firstName} {c.lastName}</span><span className="block text-xs font-normal text-forest-700">{t('clients.id', { id: c.id })}</span></> },
            { key: 'farm', header: t('table.farm'), cell: (c) => <>{c.farmName}<span className="block text-xs text-forest-700">{c.locality}</span></> },
            { key: 'phone', header: t('table.contact'), hideBelow: '2xl', nowrap: true, cell: (c) => c.phone },
            { key: 'drone', header: t('table.clientDrone'), hideBelow: 'xl', nowrap: true, cell: (c) => (c.droneId ?? <span className="text-forest-700">{t('clients.noDrone')}</span>) },
            { key: 'status', header: t('table.status'), nowrap: true, cell: (c) => <StatusBadge kind="client" status={c.status} /> },
          ]}
          actions={(c) => (
            <>
              <button type="button" className={`${btnSecondary} ${btnSm}`}
                onClick={() => setEditing({ id: c.id, initial: { firstName: c.firstName, lastName: c.lastName, farmName: c.farmName, phone: c.phone, locality: c.locality, acquiredAt: c.acquiredAt, technicianId: c.technicianId, status: c.status } })}>
                {t('common.edit')}
              </button>
              <Link className={`${btnSecondary} ${btnSm}`} to={`/admin/users?newFor=${encodeURIComponent(c.id)}`}>{t('clients.createAccount')}</Link>
            </>
          )} />
      )}
    </div>
  );
}
