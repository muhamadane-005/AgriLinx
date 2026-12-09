/** Source de position, indépendante du navigateur : GPS réel (appareil) ou SIMULATION de démonstration. */
export interface PositionFix { lng: number; lat: number; accuracy: number; at: string }
export type PositionErrorCode = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export interface PositionSource {
  /** `simulated` : jamais présentée comme une mesure réelle. */
  readonly kind: 'device' | 'simulated';
  watch(onFix: (fix: PositionFix) => void, onError: (code: PositionErrorCode) => void): () => void;
  /** Disponible uniquement pour la simulation : avance au point suivant du parcours fictif. */
  advance?(): void;
}

export function createDevicePositionSource(geo: Geolocation | undefined = typeof navigator !== 'undefined' ? navigator.geolocation : undefined): PositionSource {
  return {
    kind: 'device',
    watch(onFix, onError) {
      if (!geo) { onError('unsupported'); return () => undefined; }
      const id = geo.watchPosition(
        (p) => onFix({ lng: p.coords.longitude, lat: p.coords.latitude, accuracy: p.coords.accuracy, at: new Date(p.timestamp).toISOString() }),
        (e) => onError(e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable'),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
      );
      return () => geo.clearWatch(id);
    },
  };
}

/** Parcours FICTIF d'un champ d'environ 120 m × 80 m autour d'un point de démonstration. */
export function createSimulatedPositionSource(): PositionSource {
  const base = { lng: -15.55, lat: 14.1 };
  const dx = 60 / 107800, dy = 40 / 110700;
  const route = [
    { lng: base.lng - dx, lat: base.lat - dy }, { lng: base.lng + dx, lat: base.lat - dy },
    { lng: base.lng + dx, lat: base.lat + dy }, { lng: base.lng - dx, lat: base.lat + dy },
  ];
  let i = 0;
  const listeners = new Set<(f: PositionFix) => void>();
  const fix = (): PositionFix => ({ ...route[i % route.length], accuracy: 4 + (i % 3), at: new Date().toISOString() });
  return {
    kind: 'simulated',
    watch(onFix) {
      listeners.add(onFix);
      onFix(fix());
      return () => { listeners.delete(onFix); };
    },
    advance() {
      i += 1;
      listeners.forEach((l) => l(fix()));
    },
  };
}
