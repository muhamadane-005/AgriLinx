import { DEFAULT_OBS_FILTERS, type ObsFilters } from '../../domain/observations';

const KEY = 'agrilynx.obsFilters';

/** Les filtres survivent à l'ouverture d'une fiche : en revenant à la liste, on retrouve le même contexte (session seulement). */
export function loadObsFilters(): ObsFilters {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? { ...DEFAULT_OBS_FILTERS, ...(JSON.parse(raw) as Partial<ObsFilters>) } : DEFAULT_OBS_FILTERS;
  } catch { return DEFAULT_OBS_FILTERS; }
}

export function saveObsFilters(f: ObsFilters): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(f)); } catch { /* stockage indisponible : filtres non conservés */ }
}
