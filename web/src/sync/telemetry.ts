import type { Issue } from './manifest';

/**
 * Télémétrie de mission : JSON Lines, une position par ligne, format cible de la plateforme (docs/SYNC.md) :
 * {"t":"2026-12-07T08:00:01Z","lat":14.1,"lng":-15.55,"alt":42.5,"heading":90,"accuracy":2.1}
 * `accuracy` (m) est vivement recommandée : sans elle, la précision des observations ne peut pas être estimée.
 */
export interface TelemetryPoint { t: number; lat: number; lng: number; alt?: number; heading?: number; accuracy?: number }
export interface TelemetrySummary { points: number; firstT: number; lastT: number; center: { lat: number; lng: number }; withAccuracy: number }
export interface TelemetryResult { summary?: TelemetrySummary; points: TelemetryPoint[]; errors: Issue[]; warnings: Issue[] }

const TOLERANCE_MS = 60_000;

export function parseTelemetry(text: string, window: { startedAt: string; endedAt: string }): TelemetryResult {
  const errors: Issue[] = []; const warnings: Issue[] = []; const points: TelemetryPoint[] = [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  let bad = 0; let first = 0;
  lines.forEach((line, i) => {
    try {
      const o = JSON.parse(line) as Record<string, unknown>;
      const t = typeof o.t === 'string' ? Date.parse(o.t) : NaN;
      if (Number.isNaN(t) || typeof o.lat !== 'number' || typeof o.lng !== 'number' || o.lat < -90 || o.lat > 90 || o.lng < -180 || o.lng > 180) throw new Error('x');
      points.push({ t, lat: o.lat, lng: o.lng, alt: typeof o.alt === 'number' ? o.alt : undefined, heading: typeof o.heading === 'number' ? o.heading : undefined, accuracy: typeof o.accuracy === 'number' ? o.accuracy : undefined });
    } catch { if (!bad) first = i + 1; bad++; }
  });
  if (bad) errors.push({ code: 'telemetry_bad_lines', params: { count: bad, line: first } });
  if (points.length < 2) { errors.push({ code: 'telemetry_too_short' }); return { points, errors, warnings }; }
  if (points.some((p, i) => i > 0 && p.t < points[i - 1]!.t)) errors.push({ code: 'telemetry_not_ordered' });
  const s = Date.parse(window.startedAt), e = Date.parse(window.endedAt);
  const outside = points.filter((p) => p.t < s - TOLERANCE_MS || p.t > e + TOLERANCE_MS).length;
  if (outside) errors.push({ code: 'telemetry_outside_window', params: { count: outside } });
  const withAccuracy = points.filter((p) => p.accuracy !== undefined).length;
  if (withAccuracy < points.length) warnings.push({ code: 'telemetry_no_accuracy', params: { count: points.length - withAccuracy } });
  const center = { lat: points.reduce((a, p) => a + p.lat, 0) / points.length, lng: points.reduce((a, p) => a + p.lng, 0) / points.length };
  return { points, errors, warnings, summary: { points: points.length, firstT: points[0]!.t, lastT: points[points.length - 1]!.t, center, withAccuracy } };
}
