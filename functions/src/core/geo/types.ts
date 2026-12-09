export interface GeoPoint { lng: number; lat: number }

/** Anneau OUVERT (sans répéter le premier point) pour l'édition ; `closeRing` produit la forme stockée. */
export type Ring = GeoPoint[];

export function closeRing(ring: Ring): Ring {
  if (ring.length === 0) return [];
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first.lng === last.lng && first.lat === last.lat ? [...ring] : [...ring, { ...first }];
}

export function openRing(ring: Ring): Ring {
  if (ring.length > 1) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first.lng === last.lng && first.lat === last.lat) return ring.slice(0, -1);
  }
  return [...ring];
}
