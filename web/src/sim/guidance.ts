/**
 * Guidage vocal SIMULÉ : conversion d'un déplacement en consigne simple. Logique pure (testée).
 * Le plan du champ est en unités de scène ; 1 unité = 2 mètres dans la démonstration.
 */
export const METRES_PER_UNIT = 2;
export const metres = (units: number) => Math.max(1, Math.round(units * METRES_PER_UNIT));

export interface Vec2 { x: number; y: number }
export type Turn = 'straight' | 'left' | 'right' | 'uturn';

/** Consigne à donner pour passer de la direction `heading` à `dir` (vecteurs unitaires, axe y = profondeur de la scène). */
export function turnFor(heading: Vec2, dir: Vec2): Turn {
  const dot = heading.x * dir.x + heading.y * dir.y;
  const cross = heading.x * dir.y - heading.y * dir.x;
  if (dot > 0.9) return 'straight';
  if (dot < -0.9) return 'uturn';
  return cross < 0 ? 'left' : 'right';
}

/** Côté de la plante par rapport au cultivateur à l'arrivée. */
export const sideOf = (plantX: number, farmerX: number): 'left' | 'right' => (plantX < farmerX ? 'left' : 'right');

/** Position GPS FICTIVE d'une plante de la scène (ne correspond à aucun vrai champ). */
export const fakeGps = (x: number, z: number) => ({ lat: 14.106 - z * 0.00002, lng: 15.552 - x * 0.00002 });
export const formatGps = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)}° N · ${p.lng.toFixed(5)}° O`;
