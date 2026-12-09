import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import { CLIENT_STATUSES, PENDING_INSTALL } from '../../domain/clientStatus';
import { useI18n } from '../../i18n/I18nProvider';
import { AlertIcon, BarnIcon, CheckIcon, ChevronRightIcon, ClientsIcon, DroneIcon, InstallIcon } from '../../ui/icons';
import { ErrorBox, ListSkeleton, Panel, PageHeader, StatCard, StatusBadge, useFormatDate } from '../../ui/kit';

/** Tableau de bord : ce qui demande une action d'abord, puis les chiffres clés, puis le détail. */
export function Dashboard() {
  const api = useAdminApi();
  const { user } = useAuth();
  const { t } = useI18n();
  const fmt = useFormatDate();
  const { data, error, loading, reload } = useLoad(async () => {
    const [clients, drones, farms, users, counts, audit] = await Promise.all([
      api.listClients(), api.listDrones(), api.listFarms(), api.listUsers(), api.counts(), api.recentAudit(6),
    ]);
    return { clients, drones, farms, users, counts, audit };
  }, [api]);

  const header = <PageHeader title={t('dash.greeting', { name: user?.displayName ?? '' })} description={t('dash.subtitle')} />;
  if (loading && !data) return <div>{header}<ListSkeleton rows={4} /></div>;
  if (error || !data) return <div>{header}<ErrorBox error={error} onRetry={() => void reload()} /></div>;
  const { clients, drones, farms, users, counts, audit } = data;

  const pending = clients.filter((c) => PENDING_INSTALL.includes(c.status));
  const noAccount = clients.filter((c) => (c.status === 'install_done' || c.status === 'active') && !users.some((u) => u.clientId === c.id));
  const suspended = drones.filter((d) => d.status === 'suspended');
  const associated = drones.filter((d) => d.status === 'associated').length;
  const stock = drones.filter((d) => d.status === 'in_stock').length;

  const byStatus = CLIENT_STATUSES.map((s) => ({ s, n: clients.filter((c) => c.status === s).length }));
  const max = Math.max(1, ...byStatus.map((b) => b.n));
  const todo = pending.length + noAccount.length + suspended.length;

  return (
    <div>
      {header}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard icon={<ClientsIcon />} label={t('dash.clients')} value={clients.length} to="/admin/clients" />
        <StatCard icon={<DroneIcon />} label={t('dash.kpi.drones')} value={drones.length} to="/admin/drones" hint={t('dash.kpi.dronesHint', { associated, stock, suspended: suspended.length })} />
        <StatCard icon={<BarnIcon />} label={t('dash.kpi.farms')} value={farms.length} to="/admin/farms" hint={t('dash.kpi.farmsHint', { parcels: counts.parcels })} />
        <StatCard icon={<InstallIcon />} label={t('dash.pendingInstalls')} value={pending.length} to="/tech" tone={pending.length > 0 ? 'warn' : 'default'} />
      </div>

      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-3">
        <div className="space-y-4 lg:space-y-6 xl:col-span-2">
          <Panel id="todo" title={t('dash.todo.title')}>
            {todo === 0 ? (
              <p className="flex items-center gap-2 text-forest-800"><CheckIcon />{t('dash.todo.empty')}</p>
            ) : (
              <ul className="-my-2 divide-y divide-forest-900/10">
                {pending.length > 0 && (
                  <li className="py-3">
                    <p className="flex items-center gap-2 font-semibold text-amber-900"><AlertIcon />{t('dash.todo.installs', { count: pending.length })}</p>
                    <ul className="mt-2 space-y-1.5">
                      {pending.slice(0, 5).map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-1.5">
                          <span className="min-w-0"><span className="font-semibold">{c.firstName} {c.lastName}</span> <span className="text-sm text-forest-700">· {c.farmName}</span> <StatusBadge kind="client" status={c.status} /></span>
                          <Link to={`/tech/install/${c.id}`} className="inline-flex min-h-11 items-center gap-1 font-semibold text-forest-800 underline-offset-2 hover:underline lg:min-h-9">{t('dash.todo.resume')}<ChevronRightIcon /></Link>
                        </li>
                      ))}
                    </ul>
                  </li>
                )}
                {noAccount.length > 0 && (
                  <li className="py-3">
                    <Link to={`/admin/users?newFor=${encodeURIComponent(noAccount[0].id)}`} className="flex min-h-11 items-center justify-between gap-2 font-semibold text-amber-900">
                      <span className="flex items-center gap-2"><AlertIcon />{t('dash.todo.noAccount', { count: noAccount.length })}</span><ChevronRightIcon />
                    </Link>
                  </li>
                )}
                {suspended.length > 0 && (
                  <li className="py-3">
                    <Link to="/admin/drones" className="flex min-h-11 items-center justify-between gap-2 font-semibold text-critical">
                      <span className="flex items-center gap-2"><AlertIcon />{t('dash.todo.suspended', { count: suspended.length })}</span><ChevronRightIcon />
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </Panel>

          <Panel id="by-status" title={t('dash.byStatus')}>
            <ul className="space-y-2.5">
              {byStatus.map(({ s, n }) => (
                <li key={s} className="flex items-center gap-3 text-sm">
                  <span className="w-40 shrink-0 sm:w-52">{t(`status.client.${s}`)}</span>
                  <span className="h-2.5 flex-1 rounded-full bg-leaf-100" aria-hidden="true">
                    <span className="block h-2.5 rounded-full bg-leaf-500 transition-[width] duration-500" style={{ width: `${(n / max) * 100}%` }} />
                  </span>
                  <span className="w-6 text-right font-bold tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="space-y-4 lg:space-y-6">
          <Panel id="activity" title={t('dash.activity.title')}>
            {counts.missions === 0 && counts.observations === 0 ? <p className="text-sm text-forest-700">{t('dash.activity.none')}</p> : (
              <dl className="grid grid-cols-2 gap-3">
                <div><dt className="text-sm text-forest-700">{t('dash.missions')}</dt><dd className="text-3xl font-extrabold tabular-nums text-forest-800">{counts.missions}</dd></div>
                <div><dt className="text-sm text-forest-700">{t('dash.observations')}</dt><dd className="text-3xl font-extrabold tabular-nums text-forest-800">{counts.observations}</dd></div>
              </dl>
            )}
          </Panel>
          <Panel id="recent" title={t('dash.recent')}>
            {audit.length === 0 ? <p className="text-sm text-forest-700">{t('dash.noActivity')}</p> : (
              <ul className="space-y-3 text-sm">
                {audit.map((a) => (
                  <li key={a.id} className="border-l-2 border-leaf-500/50 pl-3"><span className="font-semibold">{t(`audit.${a.action}`)}</span> · {a.target.id}
                    <span className="block text-xs text-forest-700">{fmt(a.at)}</span></li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
