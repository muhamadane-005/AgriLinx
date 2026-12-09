import { useState, type FormEvent } from 'react';
import { useAdminApi } from '../data/AdminApiProvider';
import type { FarmInput } from '../data/types';
import { useLoad } from '../data/useLoad';
import type { Farm } from '../domain/types';
import { usePositionSource } from '../geo/usePositionSource';
import { useI18n } from '../i18n/I18nProvider';
import { btnPrimary, btnSecondary, BusyLabel, ErrorBox, Field, formCard, inputCls, RequiredNote } from '../ui/kit';

export function FarmForm({ initial, id, lockClient, onDone }: { initial: FarmInput; id?: string; lockClient?: boolean; onDone: (saved?: Farm) => void }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { data: clients } = useLoad(() => api.listClients(), [api]);
  const source = usePositionSource();
  const [posMsg, setPosMsg] = useState<string | null>(null);
  function usePosition() {
    setPosMsg(null);
    let stop = () => undefined as void;
    stop = source.watch(
      (fix) => { setV((p) => ({ ...p, center: { lng: fix.lng, lat: fix.lat } })); setPosMsg(source.kind === 'simulated' ? t('farms.position.simulated') : t('farms.position.set', { value: Math.round(fix.accuracy) })); stop(); },
      (code) => { setPosMsg(t(`gps.error.${code}`)); stop(); },
    );
  }
  const set = <K extends keyof FarmInput>(k: K, val: FarmInput[K]) => setV((p) => ({ ...p, [k]: val }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try { onDone(await api.saveFarm(v, id)); } catch (err) { setError(err); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className={formCard}>
      <h2 className="font-bold text-forest-900 col-span-full">{id ? t('farms.edit') : t('farms.new')}</h2>
      <Field label={t('farms.field.client')} required>
        <select className={inputCls} required disabled={!!id || lockClient} value={v.clientId} onChange={(e) => {
          const c = clients?.find((x) => x.id === e.target.value);
          setV((p) => ({ ...p, clientId: e.target.value, ownerName: p.ownerName || (c ? `${c.firstName} ${c.lastName}`.trim() : ''), locality: p.locality || (c?.locality ?? '') }));
        }}>
          <option value="">{t('common.choose')}</option>
          {(clients ?? []).map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} — {c.farmName}</option>)}
        </select>
      </Field>
      <Field label={t('farms.field.name')} required><input className={inputCls} required value={v.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <Field label={t('farms.field.owner')}><input className={inputCls} value={v.ownerName} onChange={(e) => set('ownerName', e.target.value)} /></Field>
      <Field label={t('farms.field.locality')}><input className={inputCls} value={v.locality} onChange={(e) => set('locality', e.target.value)} /></Field>
      <div className="col-span-full">
        <Field label={t('farms.field.description')}><textarea className={inputCls} rows={2} value={v.description ?? ''} onChange={(e) => set('description', e.target.value)} /></Field>
      </div>
      <div className="col-span-full">
        <button type="button" className={btnSecondary} onClick={usePosition}>{t('farms.position.use')}</button>
        {v.center && <span className="ml-3 text-sm">{v.center.lat.toFixed(5)}, {v.center.lng.toFixed(5)}</span>}
        {posMsg && <p className="text-sm text-forest-700" role="status">{posMsg}</p>}
      </div>
      <p className="text-sm text-forest-700 col-span-full">{t('farms.parcelsNote')}</p>
      <RequiredNote />
      <div className="col-span-full"><ErrorBox error={error} /></div>
      <div className="flex flex-wrap gap-2 col-span-full">
        <button type="submit" disabled={busy} className={btnPrimary}><BusyLabel busy={busy} busyText={t('common.saving')}>{t('common.save')}</BusyLabel></button>
        <button type="button" onClick={() => onDone()} className={btnSecondary}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

