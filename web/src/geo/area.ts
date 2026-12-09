import type { GeoPoint, Ring } from './types';

/**
 * Superficie géodésique sur l'ellipsoïde WGS84, par projection azimutale équivalente de Lambert
 * (Snyder, formules ellipsoïdales) centrée sur le polygone : une projection qui conserve les aires,
 * donc le calcul plan (formule des lacets) donne l'aire réelle sur l'ellipsoïde.
 */
const A = 6378137;
const E2 = 0.0066943799901413165;
const E = Math.sqrt(E2);
const rad = (d: number) => (d * Math.PI) / 180;

function q(phi: number): number {
  const s = Math.sin(phi);
  return (1 - E2) * (s / (1 - E2 * s * s) - (1 / (2 * E)) * Math.log((1 - E * s) / (1 + E * s)));
}
const QP = q(Math.PI / 2);
const RQ = A * Math.sqrt(QP / 2);

/** Centre approximatif (milieu de l'emprise) utilisé comme origine de projection. */
function center(ring: Ring): GeoPoint {
  const lngs = ring.map((p) => p.lng);
  const lats = ring.map((p) => p.lat);
  return { lng: (Math.min(...lngs) + Math.max(...lngs)) / 2, lat: (Math.min(...lats) + Math.max(...lats)) / 2 };
}

export function projectEqualArea(ring: Ring, origin: GeoPoint = center(ring)): Array<[number, number]> {
  const phi1 = rad(origin.lat);
  const lam0 = rad(origin.lng);
  const beta1 = Math.asin(q(phi1) / QP);
  const d = (A * Math.cos(phi1)) / (Math.sqrt(1 - E2 * Math.sin(phi1) ** 2) * RQ * Math.cos(beta1));
  return ring.map((p) => {
    const phi = rad(p.lat);
    const dl = rad(p.lng) - lam0;
    const beta = Math.asin(q(phi) / QP);
    const b = RQ * Math.sqrt(2 / (1 + Math.sin(beta1) * Math.sin(beta) + Math.cos(beta1) * Math.cos(beta) * Math.cos(dl)));
    return [b * d * Math.cos(beta) * Math.sin(dl), (b / d) * (Math.cos(beta1) * Math.sin(beta) - Math.sin(beta1) * Math.cos(beta) * Math.cos(dl))];
  });
}

/** Aire en m² (valeur absolue ; l'orientation du contour est sans importance). */
export function areaSquareMeters(ring: Ring): number {
  if (ring.length < 3) return 0;
  const xy = projectEqualArea(ring);
  let s = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

/** Distance (m) entre deux points, formule de haversine (sphère de rayon moyen : erreur < 0,5 %). */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371008.8;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function perimeterMeters(ring: Ring): number {
  let s = 0;
  for (let i = 0; i < ring.length; i++) s += distanceMeters(ring[i], ring[(i + 1) % ring.length]);
  return s;
}

export function ringCenter(ring: Ring): GeoPoint {
  return ring.length ? center(ring) : { lng: 0, lat: 0 };
}

/** 1 ha = 10 000 m². */
export const toHectares = (m2: number) => m2 / 10000;
