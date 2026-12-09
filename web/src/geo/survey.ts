import { areaSquareMeters, distanceMeters, perimeterMeters } from './area';
import type { GeoPoint, Ring } from './types';

/**
 * Relevé GPS à pied. Le GPS d'un smartphone n'est PAS un outil de délimitation cadastrale :
 * la précision de chaque point est conservée et affichée, et les mauvais points sont écartés.
 */
export const GOOD_ACCURACY_M = 10;
export const MAX_ACCURACY_M = 25;
export const MIN_STEP_M = 1;

export interface SurveyPoint extends GeoPoint { accuracy: number; at: string }
export type SurveyStatus = 'idle' | 'running' | 'paused' | 'closed';

export interface SurveyState {
  status: SurveyStatus;
  points: SurveyPoint[];
}

export type Quality = 'good' | 'weak' | 'refused';
export function qualityOf(accuracy: number): Quality {
  if (!Number.isFinite(accuracy) || accuracy > MAX_ACCURACY_M) return 'refused';
  return accuracy <= GOOD_ACCURACY_M ? 'good' : 'weak';
}

export type AddResult =
  | { ok: true; state: SurveyState }
  | { ok: false; reason: 'not_running' | 'accuracy_too_low' | 'needs_confirmation' | 'too_close'; state: SurveyState };

export const initialSurvey = (): SurveyState => ({ status: 'idle', points: [] });
export const startSurvey = (s: SurveyState): SurveyState => ({ ...s, status: 'running' });
export const pauseSurvey = (s: SurveyState): SurveyState => (s.status === 'running' ? { ...s, status: 'paused' } : s);
export const resumeSurvey = (s: SurveyState): SurveyState => (s.status === 'paused' ? { ...s, status: 'running' } : s);

/** Ajoute un point. Un point « faible » exige une confirmation explicite du technicien. */
export function addPoint(s: SurveyState, p: SurveyPoint, opts: { confirmWeak?: boolean } = {}): AddResult {
  if (s.status !== 'running') return { ok: false, reason: 'not_running', state: s };
  const quality = qualityOf(p.accuracy);
  if (quality === 'refused') return { ok: false, reason: 'accuracy_too_low', state: s };
  if (quality === 'weak' && !opts.confirmWeak) return { ok: false, reason: 'needs_confirmation', state: s };
  const last = s.points[s.points.length - 1];
  if (last && distanceMeters(last, p) < MIN_STEP_M) return { ok: false, reason: 'too_close', state: s };
  return { ok: true, state: { ...s, points: [...s.points, p] } };
}

export const undoLast = (s: SurveyState): SurveyState =>
  s.status === 'closed' ? s : { ...s, points: s.points.slice(0, -1) };

export const removePoint = (s: SurveyState, index: number): SurveyState =>
  s.status === 'closed' ? s : { ...s, points: s.points.filter((_, i) => i !== index) };

/** Correction manuelle d'un point (glissé sur la carte) : la précision d'origine est conservée (une correction à la main ne prouve pas une meilleure précision). */
export const movePoint = (s: SurveyState, index: number, to: GeoPoint): SurveyState => ({
  ...s, points: s.points.map((p, i) => (i === index ? { ...p, ...to, accuracy: p.accuracy } : p)),
});

export const closeSurvey = (s: SurveyState): SurveyState =>
  s.points.length >= 3 ? { ...s, status: 'closed' } : s;

export const reopenSurvey = (s: SurveyState): SurveyState => (s.status === 'closed' ? { ...s, status: 'paused' } : s);

export interface SurveySummary {
  ring: Ring;
  areaSquareMeters: number;
  /** Précision moyenne des points (m), arrondie au dixième. */
  meanAccuracyMeters: number;
  worstAccuracyMeters: number;
  /**
   * Incertitude ESTIMÉE de la superficie : un décalage moyen `a` de chaque sommet déplace la frontière
   * d'environ périmètre × a. C'est un ordre de grandeur, pas une garantie.
   */
  areaUncertaintySquareMeters: number;
}

export function summarize(s: SurveyState): SurveySummary {
  const ring = s.points.map(({ lng, lat }) => ({ lng, lat }));
  const acc = s.points.map((p) => p.accuracy);
  const mean = acc.length ? acc.reduce((a, b) => a + b, 0) / acc.length : 0;
  return {
    ring,
    areaSquareMeters: areaSquareMeters(ring),
    meanAccuracyMeters: Math.round(mean * 10) / 10,
    worstAccuracyMeters: acc.length ? Math.max(...acc) : 0,
    areaUncertaintySquareMeters: ring.length >= 3 ? perimeterMeters(ring) * mean : 0,
  };
}
