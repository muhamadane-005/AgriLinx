import { distanceMeters } from './area';
import { areaSquareMeters } from './area';
import { openRing, type Ring } from './types';

export type GeoIssue =
  | 'too_few_points' | 'duplicate_points' | 'out_of_range' | 'self_intersection' | 'zero_area';
export type GeoWarning = 'very_small' | 'very_large';

export interface GeoValidation {
  ok: boolean;
  errors: GeoIssue[];
  warnings: GeoWarning[];
  areaSquareMeters: number;
}

export const MIN_AREA_WARN_M2 = 25;          // < 25 m² : probablement une erreur de relevé
export const MAX_AREA_WARN_M2 = 100_000_000; // > 10 000 ha : improbable pour une parcelle

type XY = [number, number];

/** Projection équirectangulaire locale (suffisante pour tester des croisements à l'échelle d'une parcelle). */
function localPlane(ring: Ring): XY[] {
  const lat0 = (ring.reduce((s, p) => s + p.lat, 0) / ring.length) * (Math.PI / 180);
  return ring.map((p) => [p.lng * Math.cos(lat0), p.lat]);
}

function ccw(a: XY, b: XY, c: XY): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsIntersect(p1: XY, p2: XY, p3: XY, p4: XY): boolean {
  const d1 = ccw(p3, p4, p1), d2 = ccw(p3, p4, p2), d3 = ccw(p1, p2, p3), d4 = ccw(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function hasSelfIntersection(ring: Ring): boolean {
  const xy = localPlane(ring);
  const n = xy.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      // segments adjacents (partagent un sommet) : ignorés
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsIntersect(xy[i], xy[(i + 1) % n], xy[j], xy[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** Valide un contour (ouvert ou fermé). Les erreurs bloquent l'enregistrement ; les avertissements non. */
export function validateRing(input: Ring): GeoValidation {
  const ring = openRing(input);
  const errors: GeoIssue[] = [];
  const warnings: GeoWarning[] = [];

  if (ring.some((p) => !Number.isFinite(p.lng) || !Number.isFinite(p.lat) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180)) {
    errors.push('out_of_range');
  }
  // points confondus (< 0,5 m) : relevé répété ou doublon
  const dup = ring.some((p, i) => ring.slice(i + 1).some((q) => distanceMeters(p, q) < 0.5));
  if (dup) errors.push('duplicate_points');
  if (ring.length < 3) errors.push('too_few_points');

  let area = 0;
  if (!errors.includes('out_of_range') && ring.length >= 3) {
    if (hasSelfIntersection(ring)) errors.push('self_intersection');
    area = areaSquareMeters(ring);
    if (area < 1) errors.push('zero_area');
    else if (area < MIN_AREA_WARN_M2) warnings.push('very_small');
    if (area > MAX_AREA_WARN_M2) warnings.push('very_large');
  }
  return { ok: errors.length === 0, errors, warnings, areaSquareMeters: area };
}
