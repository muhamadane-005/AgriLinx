import { useState } from 'react';
import { FarmForm } from '../../components/FarmForm';
import { useAdminApi } from '../../data/AdminApiProvider';
import type { FarmInput } from '../../data/types';
import { useLoad } from '../../data/useLoad';
import { useI18n } from '../../i18n/I18nProvider';
import { BarnIcon, PlusIcon } from '../../ui/icons';
import { btnPrimary, btnSecondary, btnSm, DataTable, EmptyState, ErrorBox, ListSkeleton, PageHeader } from '../../ui/kit';
import { useToast } from '../../ui/Toast';

export function FarmsPage() {
  const api = useAdminApi();
  const { t } = useI18n();
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(async () => ({ farms: await api.listFarms(), clients: await api.listClients() }), [api]);
  const [editing, setEditing] = useState<{ id?: string; initial: FarmInput } | null>(null);
  const empty: FarmInput = { clientId: '', name: '', ownerName: '', locality: '' };
  const clientName = (id: string) => { const c = data?.clients.find((x) => x.id === id); return c ? `${c.firstName} ${c.lastName}`.trim() : id; };
  const newBtn = <button type="button" className={btnPrimary} onClick={() => setEditing({ initial: empty })}><PlusIcon />{t('farms.new')}</button>;

  return (
    <div>
      <PageHeader title={t('farms.title')} description={data ? t('list.count', { count: data.farms.length }) : undefined} action={!editing && newBtn} />
      {editing && (
        <FarmForm key={editing.id ?? 'new'} {...editing}
          onDone={(saved) => { setEditing(null); if (saved) { toast.success(t('toast.farm.saved')); void reload(); } }} />
      )}
      {loading && !data && <ListSkeleton />}
      <ErrorBox error={error} onRetry={() => void reload()} />
      {data && data.farms.length === 0 && <EmptyState icon={<BarnIcon />} title={t('farms.empty')} hint={t('farms.emptyHint')} action={!editing && newBtn} />}
      {data && data.farms.length > 0 && (
        <DataTable caption={t('farms.title')} rows={data.farms} rowKey={(f) => f.id} actionsLabel={t('table.actions')}
          columns={[
            { key: 'name', header: t('table.farm'), primary: true, cell: (f) => <><span className="font-bold">{f.name}</span>{f.description && <span className="block text-xs font-normal text-forest-700">{f.description}</span>}</> },
            { key: 'client', header: t('table.client'), cell: (f) => clientName(f.clientId) },
            { key: 'owner', header: t('table.owner2'), hideBelow: 'lg', cell: (f) => f.ownerName },
            { key: 'locality', header: t('table.locality'), cell: (f) => f.locality },
          ]}
          actions={(f) => (
            <button type="button" className={`${btnSecondary} ${btnSm}`}
              onClick={() => setEditing({ id: f.id, initial: { clientId: f.clientId, name: f.name, ownerName: f.ownerName, locality: f.locality, description: f.description } })}>
              {t('common.edit')}
            </button>
          )} />
      )}
    </div>
  );
}
