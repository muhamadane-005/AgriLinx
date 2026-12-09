import { useState, type ChangeEvent } from 'react';
import { ImportError, parseGeoFile, type ImportResult } from '../geo/importers';
import type { Ring } from '../geo/types';
import { validateRing } from '../geo/validate';
import { useI18n } from '../i18n/I18nProvider';
import { btnSecondary, inputCls } from '../ui/kit';
import { useFormat } from '../ui/format';

/** Importation GeoJSON / KML : choix du polygone à utiliser parmi ceux du fichier. */
export function ImportPanel({ onPick }: { onPick: (ring: Ring, name?: string) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setResult(null); setError(null);
    if (!file) return;
    try {
      setResult(parseGeoFile(file.name, await file.text(), file.size));
    } catch (err) {
      setError(err instanceof ImportError ? t(`import.error.${err.code}`) : t('error.unknown'));
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">{t('import.help')}</p>
      <label className="block font-medium">{t('import.choose')}
        <input className={inputCls} type="file" accept=".geojson,.json,.kml,application/geo+json,application/json,application/vnd.google-earth.kml+xml" onChange={(e) => void onFile(e)} />
      </label>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-critical">{error}</p>}
      {result && (
        <>
          <p className="font-medium">{t('import.found', { n: result.polygons.length })}</p>
          {result.warnings.map((w) => <p key={w} className="text-sm text-amber-900">⚠ {t(`import.warn.${w}`)}</p>)}
          <ul className="space-y-2">
            {result.polygons.map((p, i) => {
              const v = validateRing(p.ring);
              return (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 ring-1 ring-earth-300">
                  <span>{p.name ?? t('import.unnamed', { n: i + 1 })} · {t('parcel.points', { n: p.ring.length })} · {f.area(v.areaSquareMeters)}{!v.ok && ` · ⚠ ${t(`parcel.issue.${v.errors[0]}`)}`}</span>
                  <button type="button" className={btnSecondary} onClick={() => onPick(p.ring, p.name)}>{t('import.use')}</button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
