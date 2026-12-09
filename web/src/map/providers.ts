/**
 * Fournisseurs de fonds de carte, configurables : le code de carte ne dépend d'aucun fournisseur.
 * - OpenStreetMap : fonds standard (respecter sa politique d'usage ; à remplacer par un hébergeur de tuiles en production à fort trafic).
 * - Satellite : disponible UNIQUEMENT si VITE_SATELLITE_TILES_URL est défini (ex. un fournisseur sous licence).
 *   La licence d'un fournisseur d'imagerie doit être vérifiée avant toute mise en production.
 */
export interface TileProvider { id: string; label: 'standard' | 'satellite'; url: string; attribution: string; maxZoom: number }

export function tileProviders(env: Record<string, string | undefined> = import.meta.env as Record<string, string | undefined>): TileProvider[] {
  const list: TileProvider[] = [{
    id: 'osm', label: 'standard', url: env.VITE_STANDARD_TILES_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: env.VITE_STANDARD_TILES_ATTRIBUTION || '© contributeurs OpenStreetMap', maxZoom: 19,
  }];
  if (env.VITE_SATELLITE_TILES_URL) {
    list.push({ id: 'satellite', label: 'satellite', url: env.VITE_SATELLITE_TILES_URL, attribution: env.VITE_SATELLITE_TILES_ATTRIBUTION || '', maxZoom: 19 });
  }
  return list;
}

export interface PlaceResult { label: string; lng: number; lat: number }

/** Recherche de localité (Nominatim par défaut, configurable). Appel déclenché uniquement par l'utilisateur. */
export async function searchPlace(
  q: string,
  opts: { fetchImpl?: typeof fetch; endpoint?: string } = {},
): Promise<PlaceResult[]> {
  const query = q.trim();
  if (query.length < 2) return [];
  const endpoint = opts.endpoint ?? (import.meta.env.VITE_GEOCODER_URL as string | undefined) ?? 'https://nominatim.openstreetmap.org/search';
  const res = await (opts.fetchImpl ?? fetch)(`${endpoint}?format=jsonv2&limit=5&q=${encodeURIComponent(query)}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`geocoder_${res.status}`);
  const data = (await res.json()) as Array<{ display_name?: string; lat?: string; lon?: string }>;
  return data
    .map((d) => ({ label: d.display_name ?? '', lat: Number(d.lat), lng: Number(d.lon) }))
    .filter((d) => d.label && Number.isFinite(d.lat) && Number.isFinite(d.lng));
}
