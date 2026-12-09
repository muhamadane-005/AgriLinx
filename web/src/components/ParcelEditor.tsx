import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAdminApi } from '../data/AdminApiProvider';
import type { ParcelInput } from '../data/types';
import type { Parcel, SurveyMethod } from '../domain/types';
import { areaSquareMeters } from '../geo/area';
import { usePositionSource } from '../geo/usePositionSource';
import { closeRing, openRing, type Ring } from '../geo/types';
import { validateRing } from '../geo/validate';
import { useI18n } from '../i18n/I18nProvider';
import { btnPrimary, btnSecondary, card, ErrorBox, Field, inputCls } from '../ui/kit';
import { useFormat } from '../ui/format';
import { DrawPanel } from './DrawPanel';
import { GpsWalk, type GpsResult } from './GpsWalk';
import { ImportPanel } from './ImportPanel';

const METHODS: SurveyMethod[] = ['gps_walk', 'map_draw', 'import'];

/** Brouillon local : un relevé interrompu (batterie, réseau, appel) n'est pas perdu. Il reste sur cet appareil seulement. */
interface Draft {
  name: string; crop: string; variety: string; plantedAt: string; notes: string;
  method: SurveyMethod; ring: Ring; gps: { accuracy: number; uncertainty: number } | null;
}
const draftKey = (clientId: string, parcelId?: string) => `agrilynx.parcelDraft.${clientId}.${parcelId ?? 'new'}`;
function readDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key);
    const d = raw ? (JSON.parse(raw) as Draft) : null;
    return d && Array.isArray(d.ring) && METHODS.includes(d.method) ? d : null;
  } catch { return null; }
}
const hasContent = (d: Draft) => !!(d.name || d.crop || d.variety || d.plantedAt || d.notes || d.ring.length);

/** Création / correction d'une parcelle : trois méthodes de délimitation, validation en direct, enregistrement par le serveur. */
export function ParcelEditor({ clientId, farmId, existing, others, onDone }: {
  clientId: string; farmId: string; existing?: Parcel; others: Parcel[]; onDone: (saved: boolean) => void;
}) {
  const api = useAdminApi();
  const { t } = useI18n();
  const f = useFormat();
  const source = usePositionSource();
  const otherRings = useMemo(() => others.filter((p) => p.id !== existing?.id).map((p) => openRing(p.ring)), [others, existing]);

  const key = draftKey(clientId, existing?.id);
  const [restored] = useState(() => readDraft(key)); // lu une seule fois à l'ouverture
  const [showRestored, setShowRestored] = useState(!!restored && hasContent(restored));
  const start = restored && hasContent(restored) ? restored : null;
  const [method, setMethod] = useState<SurveyMethod>(start?.method ?? existing?.surveyMethod ?? 'gps_walk');
  const [tab, setTab] = useState<SurveyMethod>(start?.method ?? existing?.surveyMethod ?? 'gps_walk');
  const [ring, setRing] = useState<Ring>(start ? start.ring : existing ? openRing(existing.ring) : []);
  const [gps, setGps] = useState<{ accuracy: number; uncertainty: number } | null>(
    start ? start.gps : existing?.surveyAccuracyMeters !== undefined ? { accuracy: existing.surveyAccuracyMeters, uncertainty: existing.areaUncertaintySquareMeters ?? 0 } : null,
  );
  const [name, setName] = useState(start?.name ?? existing?.name ?? '');
  const [crop, setCrop] = useState(start?.crop ?? existing?.crop ?? '');
  const [variety, setVariety] = useState(start?.variety ?? existing?.variety ?? '');
  const [plantedAt, setPlantedAt] = useState(start?.plantedAt ?? existing?.plantedAt?.slice(0, 10) ?? '');
  const [notes, setNotes] = useState(start?.notes ?? existing?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const check = useMemo(() => (ring.length ? validateRing(ring) : null), [ring]);

  // État « sans brouillon » : tant que le formulaire lui est identique, rien n'est conservé.
  const [pristine] = useState(() => JSON.stringify({
    name: existing?.name ?? '', crop: existing?.crop ?? '', variety: existing?.variety ?? '', plantedAt: existing?.plantedAt?.slice(0, 10) ?? '', notes: existing?.notes ?? '',
    method: existing?.surveyMethod ?? 'gps_walk', ring: existing ? openRing(existing.ring) : [],
    gps: existing?.surveyAccuracyMeters !== undefined ? { accuracy: existing.surveyAccuracyMeters, uncertainty: existing.areaUncertaintySquareMeters ?? 0 } : null,
  } satisfies Draft));
  useEffect(() => {
    const d: Draft = { name, crop, variety, plantedAt, notes, method, ring, gps };
    try {
      if (hasContent(d) && JSON.stringify(d) !== pristine) localStorage.setItem(key, JSON.stringify(d));
      else localStorage.removeItem(key);
    } catch { /* stockage indisponible : pas de brouillon */ }
  }, [key, pristine, name, crop, variety, plantedAt, notes, method, ring, gps]);
  const clearDraft = () => { try { localStorage.removeItem(key); } catch { /* sans objet */ } };

  function onGps(r: GpsResult | null) {
    if (!r) { setRing([]); setGps(null); return; } // relevé rouvert : le contour n'est plus validé
    setRing(r.ring); setMethod('gps_walk');
    setGps({ accuracy: r.meanAccuracyMeters, uncertainty: r.areaUncertaintySquareMeters });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!check?.ok) return;
    setBusy(true); setError(null);
    const input: ParcelInput = {
      clientId, farmId, name, crop, ring: closeRing(ring), surveyMethod: method,
      ...(variety.trim() ? { variety } : {}),
      ...(plantedAt ? { plantedAt: `${plantedAt}T00:00:00.000Z` } : {}),
      ...(notes.trim() ? { notes } : {}),
      ...(method === 'gps_walk' && gps ? { surveyAccuracyMeters: gps.accuracy, areaUncertaintySquareMeters: gps.uncertainty } : {}),
    };
    try { await api.saveParcel(input, existing?.id); clearDraft(); onDone(true); } catch (err) { setError(err); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-4`}>
      <h2 className="text-lg font-bold text-forest-900">{existing ? t('parcel.title.edit') : t('parcel.title.new')}</h2>
      {showRestored && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-leaf-500 bg-leaf-100 p-3 text-sm">
          <span>{t('parcel.draft.restored', { n: ring.length, method: t(`parcel.method.${method}`) })}</span>
          <button type="button" className={btnSecondary} onClick={() => { clearDraft(); setShowRestored(false); setRing(existing ? openRing(existing.ring) : []); setGps(null); setName(existing?.name ?? ''); setCrop(existing?.crop ?? ''); setVariety(existing?.variety ?? ''); setPlantedAt(existing?.plantedAt?.slice(0, 10) ?? ''); setNotes(existing?.notes ?? ''); }}>{t('parcel.draft.discard')}</button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('parcel.field.name')}><input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('parcel.field.crop')}><input className={inputCls} required value={crop} onChange={(e) => setCrop(e.target.value)} /></Field>
        <Field label={t('parcel.field.variety')}><input className={inputCls} value={variety} onChange={(e) => setVariety(e.target.value)} /></Field>
        <Field label={t('parcel.field.plantedAt')}><input className={inputCls} type="date" value={plantedAt} onChange={(e) => setPlantedAt(e.target.value)} /></Field>
        <div className="col-span-full"><Field label={t('parcel.field.notes')}><textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field></div>
      </div>

      <div>
        <p className="font-bold text-forest-900">{t('parcel.method.label')}</p>
        <div role="tablist" className="mt-2 flex flex-wrap gap-2">
          {METHODS.map((m) => (
            <button key={m} type="button" role="tab" aria-selected={tab === m} onClick={() => setTab(m)}
              className={`min-h-11 rounded-lg px-4 font-semibold ${tab === m ? 'bg-forest-800 text-cream' : 'bg-white text-forest-900 ring-1 ring-earth-500 hover:bg-leaf-100'}`}>
              {t(`parcel.method.${m}`)}
            </button>
          ))}
        </div>
        {tab !== 'import' && <p className="mt-2 text-sm">{t(`parcel.legend.${tab}`)}</p>}
        <div className="mt-3" role="tabpanel">
          {tab === 'gps_walk' && <GpsWalk source={source} others={otherRings} onResult={onGps} />}
          {tab === 'map_draw' && <DrawPanel ring={ring} others={otherRings} onRingChange={(r) => { setRing(r); setMethod('map_draw'); setGps(null); }} />}
          {tab === 'import' && <ImportPanel onPick={(r, n) => { setRing(r); setMethod('import'); setGps(null); if (n && !name) setName(n); }} />}
        </div>
      </div>

      <section aria-live="polite" className="rounded-xl bg-cream p-3">
        <h3 className="font-bold">{t('parcel.check.title')}</h3>
        {!check ? <p>{t('parcel.noGeometry')}</p> : (
          <>
            <p>{t('parcel.points', { n: ring.length })} · {t('parcel.area')} : <strong>{f.area(check.areaSquareMeters || areaSquareMeters(ring))}</strong></p>
            {method === 'gps_walk' && gps && (
              <p className="text-sm">{t('parcel.accuracy', { value: f.num(gps.accuracy, 1) })} · {t('parcel.uncertainty', { value: f.num(gps.uncertainty) })}</p>
            )}
            {check.errors.map((c) => <p key={c} role="alert" className="font-medium text-critical">✕ {t(`parcel.issue.${c}`)}</p>)}
            {check.warnings.map((c) => <p key={c} className="text-amber-900">⚠ {t(`parcel.warn.${c}`)}</p>)}
          </>
        )}
        <p className="mt-2 text-xs text-forest-700">{t('parcel.disclaimer')}</p>
      </section>

      <ErrorBox error={error} />
      <div className="flex gap-2">
        <button type="submit" className={btnPrimary} disabled={busy || !check?.ok}>{busy ? t('common.saving') : t('common.save')}</button>
        <button type="button" className={btnSecondary} onClick={() => { clearDraft(); onDone(false); }}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}
