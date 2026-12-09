import { useState, type FormEvent } from 'react';
import { useAdminApi } from '../data/AdminApiProvider';
import type { ClientInput } from '../data/types';
import { useLoad } from '../data/useLoad';
import { CLIENT_STATUSES } from '../domain/clientStatus';
import { OTHER_REGION, SENEGAL_REGIONS } from '../domain/regions';
import type { Client } from '../domain/types';
import { useI18n } from '../i18n/I18nProvider';
import { LOCALES, type LocaleCode } from '../i18n/types';
import { btnPrimary, btnSecondary, BusyLabel, ErrorBox, Field, formCard, inputCls, RequiredNote } from '../ui/kit';

export const EMPTY_CLIENT: ClientInput = { firstName: '', lastName: '', farmName: '', phone: '', locality: '', status: 'registered' };

export function ClientForm({ initial, id, onDone }: { initial: ClientInput; id?: string; onDone: (saved?: Client) => void }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { data: users } = useLoad(() => api.listUsers(), [api]);
  const technicians = (users ?? []).filter((u) => u.role === 'technician' && !u.disabled);
  const set = <K extends keyof ClientInput>(k: K, val: ClientInput[K]) => setV((p) => ({ ...p, [k]: val }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const saved = await api.saveClient({ ...v, acquiredAt: v.acquiredAt || undefined, technicianId: v.technicianId || undefined }, id);
      onDone(saved);
    } catch (err) { setError(err); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className={formCard}>
      <h2 className="font-bold text-forest-900 col-span-full">{id ? t('clients.edit') : t('clients.new')}</h2>
      <Field label={t('clients.field.firstName')}><input className={inputCls} value={v.firstName} onChange={(e) => set('firstName', e.target.value)} /></Field>
      <Field label={t('clients.field.lastName')} required><input className={inputCls} required autoFocus value={v.lastName} onChange={(e) => set('lastName', e.target.value)} /></Field>
      <Field label={t('clients.field.farmName')} required><input className={inputCls} required value={v.farmName} onChange={(e) => set('farmName', e.target.value)} /></Field>
      <Field label={t('clients.field.phone')}><input className={inputCls} type="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
      <Field label={t('clients.field.locality')}><input className={inputCls} value={v.locality} onChange={(e) => set('locality', e.target.value)} /></Field>
      <Field label={t('clients.field.region')}>
        <select className={inputCls} value={v.region ?? ''} onChange={(e) => set('region', e.target.value || undefined)}>
          <option value="">{t('clients.region.choose')}</option>
          {SENEGAL_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          <option value={OTHER_REGION}>{t('clients.region.other')}</option>
        </select>
      </Field>
      <Field label={t('clients.field.preferredLocale')} hint={t('clients.preferredLocale.hint')}>
        <select className={inputCls} value={v.preferredLocale ?? 'fr'} onChange={(e) => set('preferredLocale', e.target.value as LocaleCode)}>
          {LOCALES.map((l) => <option key={l.code} value={l.code}>{l.nativeName}</option>)}
        </select>
      </Field>
      <Field label={t('clients.field.acquiredAt')}>
        <input className={inputCls} type="date" value={v.acquiredAt?.slice(0, 10) ?? ''} onChange={(e) => set('acquiredAt', e.target.value ? `${e.target.value}T00:00:00.000Z` : undefined)} />
      </Field>
      <Field label={t('clients.field.technician')}>
        <select className={inputCls} value={v.technicianId ?? ''} onChange={(e) => set('technicianId', e.target.value || undefined)}>
          <option value="">{t('common.none')}</option>
          {technicians.map((u) => <option key={u.id} value={u.id}>{u.displayName}</option>)}
        </select>
      </Field>
      <Field label={t('clients.field.status')}>
        <select className={inputCls} value={v.status} onChange={(e) => set('status', e.target.value as Client['status'])}>
          {CLIENT_STATUSES.map((s) => <option key={s} value={s}>{t(`status.client.${s}`)}</option>)}
        </select>
      </Field>
      <RequiredNote />
      <div className="col-span-full"><ErrorBox error={error} /></div>
      <div className="flex flex-wrap gap-2 col-span-full">
        <button type="submit" disabled={busy} className={btnPrimary}><BusyLabel busy={busy} busyText={t('common.saving')}>{t('common.save')}</BusyLabel></button>
        <button type="button" onClick={() => onDone()} className={btnSecondary}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

