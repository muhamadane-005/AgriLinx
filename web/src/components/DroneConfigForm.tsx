import { useState, type FormEvent } from 'react';
import { useAdminApi } from '../data/AdminApiProvider';
import type { DroneConfigInput } from '../data/types';
import { DRONE_CLOCKS, DRONE_CONFIG_STATUSES, type Drone } from '../domain/types';
import { useI18n } from '../i18n/I18nProvider';
import { btnPrimary, BusyLabel, card, ErrorBox, Field, inputCls } from '../ui/kit';

/**
 * Configuration matérielle du drone (caméra, module GPS, horloge, état à la livraison).
 * C'est un relevé ADMINISTRATIF saisi par le technicien : il ne teste pas la liaison radio ni la synchronisation.
 * Aucun mot de passe ni clé secrète ne doit y être saisi.
 */
export function DroneConfigForm({ drone, onSaved }: { drone: Drone; onSaved: () => void }) {
  const api = useAdminApi();
  const { t } = useI18n();
  const c = drone.config;
  const [v, setV] = useState<DroneConfigInput>({ camera: c?.camera ?? '', gpsModule: c?.gpsModule ?? '', clock: c?.clock ?? 'integrated_gnss', configStatus: c?.configStatus ?? 'to_test', notes: c?.notes ?? '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof DroneConfigInput>(k: K, val: DroneConfigInput[K]) => { setSaved(false); setV((p) => ({ ...p, [k]: val })); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setSaved(false);
    try { await api.saveDroneConfig(drone.id, v); setSaved(true); onSaved(); } catch (err) { setError(err); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={(e) => void submit(e)} className={`${card} grid gap-3 sm:grid-cols-2`} aria-label={t('drone.config.title')}>
      <h2 className="col-span-full font-bold">{t('drone.config.title')}</h2>
      <p className="col-span-full text-sm">{t('drone.config.intro')}</p>
      <Field label={t('drone.config.camera')}><input className={inputCls} maxLength={120} value={v.camera ?? ''} onChange={(e) => set('camera', e.target.value)} /></Field>
      <Field label={t('drone.config.gpsModule')}><input className={inputCls} maxLength={120} value={v.gpsModule ?? ''} onChange={(e) => set('gpsModule', e.target.value)} /></Field>
      <Field label={t('drone.config.clock')}>
        <select className={inputCls} value={v.clock ?? ''} onChange={(e) => set('clock', e.target.value as DroneConfigInput['clock'])}>
          {DRONE_CLOCKS.map((k) => <option key={k} value={k}>{t(`drone.clock.${k}`)}</option>)}
        </select>
      </Field>
      <Field label={t('drone.config.status')}>
        <select className={inputCls} value={v.configStatus ?? ''} onChange={(e) => set('configStatus', e.target.value as DroneConfigInput['configStatus'])}>
          {DRONE_CONFIG_STATUSES.map((k) => <option key={k} value={k}>{t(`drone.configStatus.${k}`)}</option>)}
        </select>
      </Field>
      <div className="col-span-full"><Field label={t('drone.config.notes')}><textarea className={inputCls} rows={2} maxLength={500} value={v.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field></div>
      <p role="note" className="col-span-full rounded-lg bg-amber-100 p-3 text-sm text-amber-900">{t('drone.config.noSecret')}</p>
      <div className="col-span-full" aria-live="polite"><ErrorBox error={error} />{saved && <p role="status" className="font-semibold text-forest-800">{t('drone.config.saved')}</p>}</div>
      <div className="col-span-full"><button type="submit" className={btnPrimary} disabled={busy}><BusyLabel busy={busy} busyText={t('common.saving')}>{t('drone.config.save')}</BusyLabel></button></div>
    </form>
  );
}
