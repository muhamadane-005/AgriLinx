import { distanceMeters } from './area';
import type { GeoPoint } from './types';

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Cap initial (degrés, 0 = Nord, sens horaire) pour aller de `from` à `to` en ligne droite. */
export function bearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const dLng = rad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(rad(to.lat));
  const x = Math.cos(rad(from.lat)) * Math.sin(rad(to.lat)) - Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(dLng);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export const COMPASS_KEYS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;
export type CompassKey = (typeof COMPASS_KEYS)[number];

/** Huit directions générales. */
export function compassKey(degrees: number): CompassKey {
  return COMPASS_KEYS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

export interface GuidanceReading {
  distanceMeters: number;
  bearing: number;
  compass: CompassKey;
  /**
   * Vrai si l'utilisateur est dans le cercle d'incertitude (précision de son GPS + incertitude de la position de
   * l'observation) : on ne peut alors plus affirmer de direction fiable, seulement « vous êtes dans la zone ».
   */
  inZone: boolean;
}

/** Distance et direction GÉNÉRALES (à vol d'oiseau). Ce n'est pas un itinéraire praticable. */
export function readGuidance(me: GeoPoint, target: GeoPoint, uncertaintyMeters: number, accuracyMeters: number): GuidanceReading {
  const d = distanceMeters(me, target);
  const b = bearingDegrees(me, target);
  return { distanceMeters: d, bearing: b, compass: compassKey(b), inZone: d <= uncertaintyMeters + accuracyMeters };
}
