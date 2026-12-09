import { openRing, type GeoPoint, type Ring } from './types';

export interface ImportedPolygon { name?: string; ring: Ring }
export type ImportWarning = 'holes_ignored' | 'non_polygon_skipped' | 'altitude_dropped' | 'multipolygon_split';
export interface ImportResult { polygons: ImportedPolygon[]; warnings: ImportWarning[] }

export class ImportError extends Error {
  constructor(public code: 'invalid_json' | 'invalid_xml' | 'no_polygon' | 'unsupported_format' | 'too_large') {
    super(code);
  }
}

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function toPoint(c: unknown): GeoPoint | null {
  if (!Array.isArray(c) || c.length < 2) return null;
  const [lng, lat] = c as number[];
  return Number.isFinite(lng) && Number.isFinite(lat) ? { lng, lat } : null;
}

function ringFromCoords(coords: unknown): Ring | null {
  if (!Array.isArray(coords)) return null;
  const pts = coords.map(toPoint);
  if (pts.some((p) => p === null)) return null;
  return openRing(pts as Ring);
}

/** GeoJSON : Polygon, MultiPolygon, Feature, FeatureCollection, GeometryCollection. WGS84 [lon, lat] attendu. */
export function parseGeoJSON(text: string): ImportResult {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new ImportError('invalid_json'); }
  const polygons: ImportedPolygon[] = [];
  const warnings = new Set<ImportWarning>();

  const geometry = (g: unknown, name?: string): void => {
    if (!g || typeof g !== 'object') return;
    const geo = g as { type?: string; coordinates?: unknown; geometries?: unknown[] };
    if (geo.type === 'Polygon' && Array.isArray(geo.coordinates)) {
      const rings = geo.coordinates as unknown[];
      if (rings.length > 1) warnings.add('holes_ignored');
      const ring = ringFromCoords(rings[0]);
      if (ring) polygons.push({ name, ring });
      if ((rings[0] as unknown[] | undefined)?.some((c) => Array.isArray(c) && c.length > 2)) warnings.add('altitude_dropped');
    } else if (geo.type === 'MultiPolygon' && Array.isArray(geo.coordinates)) {
      const parts = geo.coordinates as unknown[][];
      if (parts.length > 1) warnings.add('multipolygon_split');
      parts.forEach((poly, i) => geometry({ type: 'Polygon', coordinates: poly }, name && parts.length > 1 ? `${name} ${i + 1}` : name));
    } else if (geo.type === 'GeometryCollection' && Array.isArray(geo.geometries)) {
      geo.geometries.forEach((x) => geometry(x, name));
    } else if (geo.type) {
      warnings.add('non_polygon_skipped');
    }
  };

  const node = data as { type?: string; features?: unknown[]; geometry?: unknown; properties?: { name?: unknown } };
  if (node?.type === 'FeatureCollection' && Array.isArray(node.features)) {
    for (const f of node.features as Array<typeof node>) {
      geometry(f.geometry, typeof f.properties?.name === 'string' ? f.properties.name : undefined);
    }
  } else if (node?.type === 'Feature') {
    geometry(node.geometry, typeof node.properties?.name === 'string' ? node.properties.name : undefined);
  } else {
    geometry(data);
  }
  if (polygons.length === 0) throw new ImportError('no_polygon');
  return { polygons, warnings: [...warnings] };
}

/** KML : <Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>lon,lat[,alt] …. */
export function parseKML(text: string): ImportResult {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) throw new ImportError('invalid_xml');
  const polygons: ImportedPolygon[] = [];
  const warnings = new Set<ImportWarning>();

  const placemarks = Array.from(doc.getElementsByTagName('Placemark'));
  for (const pm of placemarks) {
    const name = pm.getElementsByTagName('name')[0]?.textContent?.trim() || undefined;
    const polys = Array.from(pm.getElementsByTagName('Polygon'));
    if (polys.length === 0 && (pm.getElementsByTagName('Point').length || pm.getElementsByTagName('LineString').length)) {
      warnings.add('non_polygon_skipped');
    }
    if (polys.length > 1) warnings.add('multipolygon_split');
    polys.forEach((poly, i) => {
      if (poly.getElementsByTagName('innerBoundaryIs').length) warnings.add('holes_ignored');
      const raw = poly.getElementsByTagName('outerBoundaryIs')[0]?.getElementsByTagName('coordinates')[0]?.textContent ?? '';
      const tuples = raw.trim().split(/\s+/).filter(Boolean).map((s) => s.split(',').map(Number));
      if (tuples.some((t) => t.length > 2 && Number.isFinite(t[2]) && t[2] !== 0)) warnings.add('altitude_dropped');
      const ring = ringFromCoords(tuples);
      if (ring && ring.length >= 3) polygons.push({ name: name && polys.length > 1 ? `${name} ${i + 1}` : name, ring });
    });
  }
  if (polygons.length === 0) throw new ImportError('no_polygon');
  return { polygons, warnings: [...warnings] };
}

/** Choisit l'analyseur selon l'extension ou le contenu. */
export function parseGeoFile(fileName: string, text: string, size = text.length): ImportResult {
  if (size > MAX_IMPORT_BYTES) throw new ImportError('too_large');
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.kml')) return parseKML(text);
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) return parseGeoJSON(text);
  const t = text.trimStart();
  if (t.startsWith('{')) return parseGeoJSON(text);
  if (t.startsWith('<')) return parseKML(text);
  throw new ImportError('unsupported_format');
}

/** Export standard (GeoJSON Polygon, anneau fermé) — format géographique de référence d'AgriLYNX. */
export function toGeoJSONPolygon(ring: Ring): { type: 'Polygon'; coordinates: number[][][] } {
  const closed = [...ring, ring[0]];
  return { type: 'Polygon', coordinates: [closed.map((p) => [p.lng, p.lat])] };
}
