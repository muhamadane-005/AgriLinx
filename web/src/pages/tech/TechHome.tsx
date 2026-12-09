import { Link } from 'react-router-dom';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import { PENDING_INSTALL } from '../../domain/clientStatus';
import type { Client } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { InstallIcon, PlusIcon, SyncIcon } from '../../ui/icons';
import { btnPrimary, btnSecondary, btnSm, EmptyState, ErrorBox, ListSkeleton, PageHeader, Panel, StatusBadge } from '../../ui/kit';

const isDone = (c: Client) => c.status === 'install_done' || c.status === 'active';

/** Accueil du technicien : ce qu'il y a à faire en premier (installations à reprendre), puis ce qui est terminé. */
export function TechHome() {
  const api = useAdminApi();
  const { t } = useI18n();
  const { data, error, loading, reload } = useLoad(() => api.listClients(), [api]);
  const todo = (data ?? []).filter((c) => !isDone(c) && c.status !== 'suspended' && (PENDING_INSTALL.includes(c.status) || c.status === 'registered' || c.status === 'prospect'));
  const done = (data ?? []).filter(isDone);
  const newBtn = <Link className={btnPrimary} to="/tech/install/new"><PlusIcon />{t('tech.newInstall')}</Link>;
  const headerActions = <div className="flex flex-wrap gap-2"><Link className={btnSecondary} to="/sync"><SyncIcon />{t('tech.sync')}</Link>{newBtn}</div>;

  const row = (c: Client) => (
    <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-base font-bold">{c.firstName} {c.lastName} <StatusBadge kind="client" status={c.status} /></p>
        <p className="text-sm text-forest-700">{c.farmName} · {c.locality}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {isDone(c)
          ? <>
              <Link className={`${btnSecondary} ${btnSm}`} to={`/tech/install/${c.id}`}>{t('tech.open')}</Link>
              <Link className={`${btnPrimary} ${btnSm}`} to={`/tech/report/${c.id}`}>{t('tech.report')}</Link>
            </>
          : <Link className={`${btnPrimary} ${btnSm}`} to={`/tech/install/${c.id}`}>{t('tech.resume')}</Link>}
      </div>
    </li>
  );

  return (
    <div>
      <PageHeader title={t('tech.title')} description={t('tech.intro')} action={headerActions} />
      {loading && !data && <ListSkeleton />}
      <ErrorBox error={error} onRetry={() => void reload()} />
      {data && data.length === 0 && <EmptyState icon={<InstallIcon />} title={t('clients.empty')} hint={t('tech.noneHint')} action={newBtn} />}
      {data && data.length > 0 && (
        <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-2">
          <Panel id="todo" title={t('tech.section.todo')}>
            {todo.length === 0 ? <EmptyState title={t('tech.none')} hint={t('tech.noneHint')} /> : <ul className="divide-y divide-forest-900/10">{todo.map(row)}</ul>}
          </Panel>
          {done.length > 0 && (
            <Panel id="done" title={t('tech.section.done')}>
              <ul className="divide-y divide-forest-900/10">{done.map(row)}</ul>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
