import { useState, type KeyboardEvent } from 'react';
import type { Ring } from '../geo/types';
import { useI18n } from '../i18n/I18nProvider';
import { LazyMap } from '../map/LazyMap';
import { searchPlace, tileProviders, type PlaceResult } from '../map/providers';
import { btnSecondary, inputCls } from '../ui/kit';

/** Dessin sur carte : recherche de la localité, puis un clic par sommet ; les sommets se déplacent au glisser. */
export function DrawPanel({ ring, others, onRingChange }: { ring: Ring; others: Ring[]; onRingChange: (r: Ring) => void }) {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [error, setError] = useState(false);
  const [fly, setFly] = useState<{ lng: number; lat: number; zoom: number; nonce: number } | null>(null);
  const hasSatellite = tileProviders().some((p) => p.label === 'satellite');

  async function search() {
    setError(false);
    try {
      const r = await searchPlace(q);
      setResults(r);
      if (r[0]) setFly({ lng: r[0].lng, lat: r[0].lat, zoom: 16, nonce: Date.now() });
    } catch { setError(true); setResults(null); }
  }

  return (
    <div className="space-y-3">
      {/* Pas de <form> : ce panneau est déjà dans le formulaire de la parcelle (les formulaires ne s'imbriquent pas). */}
      <div className="flex gap-2">
        <label className="flex-1"><span className="sr-only">{t('draw.search')}</span>
          <input className={inputCls} type="search" placeholder={t('draw.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); void search(); } }} /></label>
        <button type="button" className={btnSecondary} onClick={() => void search()}>{t('draw.search')}</button>
      </div>
      {error && <p role="alert" className="text-critical">{t('error.network')}</p>}
      {results && results.length === 0 && <p>{t('draw.noResult')}</p>}
      {results && results.length > 1 && (
        <ul className="text-sm">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}><button type="button" className="min-h-9 text-left underline" onClick={() => setFly({ lng: r.lng, lat: r.lat, zoom: 16, nonce: Date.now() })}>{r.label}</button></li>
          ))}
        </ul>
      )}
      {!hasSatellite && <p className="text-sm text-forest-700">{t('draw.satelliteMissing')}</p>}
      <p className="text-sm">{t('draw.help')}</p>
      <LazyMap ring={ring} others={others} drawing editable flyTo={fly} onRingChange={onRingChange} vertexKind="manual" />
      <div className="flex gap-2">
        <button type="button" className={btnSecondary} disabled={ring.length === 0} onClick={() => onRingChange(ring.slice(0, -1))}>{t('draw.undo')}</button>
        <button type="button" className={btnSecondary} disabled={ring.length === 0} onClick={() => onRingChange([])}>{t('draw.clear')}</button>
      </div>
    </div>
  );
}
