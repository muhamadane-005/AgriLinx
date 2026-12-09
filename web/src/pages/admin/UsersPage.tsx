import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import { canCreateRole, canManageUser } from '../../domain/permissions';
import type { Role } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { PlusIcon, UsersIcon } from '../../ui/icons';
import { Badge, btnDanger, btnPrimary, btnSecondary, btnSm, BusyLabel, DataTable, EmptyState, ErrorBox, Field, formCard, inputCls, ListSkeleton, PageHeader, RequiredNote, SecretReveal } from '../../ui/kit';
import { useToast } from '../../ui/Toast';
import type { UserProfile } from '../../domain/types';

const ALL_ROLES: Role[] = ['super_admin', 'admin', 'technician', 'farmer', 'advisor'];

export function UsersPage() {
  const api = useAdminApi();
  const { user: me } = useAuth();
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const newFor = params.get('newFor');
  const { data, error, loading, reload } = useLoad(async () => ({ users: await api.listUsers(), clients: await api.listClients() }), [api]);

  const [open, setOpen] = useState(!!newFor);
  const [form, setForm] = useState<{ email: string; displayName: string; role: Role; clientId: string }>({
    email: '', displayName: '', role: newFor ? 'farmer' : 'technician', clientId: newFor ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [created, setCreated] = useState<{ name: string; password: string } | null>(null);
  const [roleFilter, setRoleFilter] = useState('');
  const toast = useToast();
  const [toDisable, setToDisable] = useState<UserProfile | null>(null);
  const [disableBusy, setDisableBusy] = useState(false);

  if (!me) return null;
  const actor = { uid: me.uid, role: me.role };
  const creatable = ALL_ROLES.filter((r) => canCreateRole(actor, r));
  const needsClient = form.role === 'farmer' || form.role === 'advisor';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setFormError(null);
    try {
      const r = await api.createUser({ email: form.email, displayName: form.displayName, role: form.role, clientId: needsClient ? form.clientId : undefined });
      setCreated({ name: form.displayName, password: r.temporaryPassword });
      toast.success(t('toast.user.created', { name: form.displayName }));
      setOpen(false); setParams({}, { replace: true });
      setForm({ email: '', displayName: '', role: 'technician', clientId: '' });
      void reload();
    } catch (err) { setFormError(err); } finally { setBusy(false); }
  }

  async function toggle(u: UserProfile, disabled: boolean) {
    setActionError(null); setDisableBusy(true);
    try {
      await api.setUserDisabled(u.id, disabled);
      toast.success(t(disabled ? 'toast.user.disabled' : 'toast.user.enabled', { name: u.displayName }));
      setToDisable(null);
      await reload();
    } catch (err) { setActionError(err); setToDisable(null); } finally { setDisableBusy(false); }
  }

  const users = (data?.users ?? []).filter((u) => !roleFilter || u.role === roleFilter);
  const clientName = (id?: string) => { const c = data?.clients.find((x) => x.id === id); return c ? `${c.firstName} ${c.lastName} — ${c.farmName}`.trim() : id; };

  return (
    <div>
      <PageHeader title={t('users.title')}
        description={data ? t('list.count', { count: data.users.length }) : undefined}
        action={!open && <button type="button" className={btnPrimary} onClick={() => setOpen(true)}><PlusIcon />{t('users.new')}</button>} />

      {created && (
        <div className="mb-5">
          <SecretReveal title={t('users.password.title')} warning={t('users.password.warning', { name: created.name })}
            value={created.password} doneLabel={t('users.password.done')} onDone={() => setCreated(null)} />
        </div>
      )}

      {open && (
        <form onSubmit={submit} className={formCard}>
          <h2 className="text-lg font-bold text-forest-900 col-span-full">{t('users.new')}</h2>
          <Field label={t('users.field.email')} required><input className={inputCls} type="email" required autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label={t('users.field.name')} required><input className={inputCls} required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></Field>
          <Field label={t('users.field.role')}>
            <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              {creatable.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
            </select>
          </Field>
          {needsClient && (
            <Field label={t('users.field.client')} required>
              <select className={inputCls} required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                <option value="">{t('common.choose')}</option>
                {data?.clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} — {c.farmName}</option>)}
              </select>
            </Field>
          )}
          <RequiredNote />
          <div className="col-span-full"><ErrorBox error={formError} /></div>
          <div className="flex flex-wrap gap-2 col-span-full">
            <button type="submit" disabled={busy} className={btnPrimary}><BusyLabel busy={busy} busyText={t('common.saving')}>{t('common.save')}</BusyLabel></button>
            <button type="button" className={btnSecondary} onClick={() => { setOpen(false); setParams({}, { replace: true }); }}>{t('common.cancel')}</button>
          </div>
        </form>
      )}

      <label className="mb-4 block max-w-xs"><span className="sr-only">{t('users.filter.role')}</span>
        <select className={inputCls} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">{t('common.all')}</option>
          {ALL_ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
        </select>
      </label>

      {loading && !data && <ListSkeleton />}
      <ErrorBox error={error} onRetry={() => void reload()} />
      <ErrorBox error={actionError} />
      {data && users.length === 0 && <EmptyState icon={<UsersIcon />} title={t('users.empty')} />}
      {users.length > 0 && (
        <DataTable caption={t('users.title')} rows={users} rowKey={(u) => u.id} actionsLabel={t('table.actions')}
          columns={[
            { key: 'name', header: t('table.user'), primary: true, cell: (u) => <span className="inline-flex flex-wrap items-center gap-2"><span className="font-bold">{u.displayName}</span>{u.disabled && <Badge tone="bg-red-100 text-critical">{t('users.disabledBadge')}</Badge>}</span> },
            { key: 'email', header: t('table.email'), cell: (u) => <span className="break-all">{u.email}</span> },
            { key: 'role', header: t('table.role'), cell: (u) => t(`role.${u.role}`) },
            { key: 'client', header: t('table.linked'), hideBelow: 'lg', cell: (u) => (u.clientId ? clientName(u.clientId) : <span className="text-forest-700">—</span>) },
          ]}
          actions={(u) => (u.id !== me.uid && canManageUser(actor, u.role) ? (
            <button type="button" className={`${u.disabled ? btnSecondary : btnDanger} ${btnSm}`} onClick={() => (u.disabled ? void toggle(u, false) : setToDisable(u))}>
              {u.disabled ? t('users.enable') : t('users.disable')}
            </button>
          ) : null)} />
      )}
      <ConfirmDialog open={!!toDisable} busy={disableBusy} title={t('users.disable.title')}
        message={toDisable ? t('users.disable.body', { name: toDisable.displayName }) : ''} confirmLabel={t('users.disable.confirm')}
        onConfirm={() => toDisable && void toggle(toDisable, true)} onCancel={() => setToDisable(null)} />
    </div>
  );
}
