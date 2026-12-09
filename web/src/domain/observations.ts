import { distanceMeters } from '../geo/area';
import type { Mission, Observation, ObservationStatus, Parcel, SymptomCode } from './types';

export const SYMPTOMS: SymptomCode[] = ['yellowing', 'discoloration', 'leaf_spots', 'wilting', 'necrosis', 'deformation', 'growth_anomaly', 'other'];

/** Nombre de causes possibles décrites pour chaque symptôme (clés `symptom.<code>.cause1…`). */
export const CAUSE_COUNT: Record<SymptomCode, number> = {
  yellowing: 4, discoloration: 4, leaf_spots: 4, wilting: 4, necrosis: 4, deformation: 4, growth_anomaly: 4, other: 2,
};

export const OBSERVATION_STATUSES: ObservationStatus[] = ['new', 'to_review', 'verified', 'monitoring', 'resolved', 'unconfirmed'];

/**
 * Statuts qu'un agriculteur peut appliquer lui-même. « verified » (vérifiée) est réservé au personnel/conseiller :
 * c'est une validation agronomique, pas une opinion de l'agriculteur. Les règles Firestore appliquent la même liste.
 */
export const FARMER_STATUSES: ObservationStatus[] = ['to_review', 'monitoring', 'resolved', 'unconfirmed'];

export function canFarmerSetStatus(status: ObservationStatus): boolean {
  return FARMER_STATUSES.includes(status);
}

/** Observations encore « ouvertes » : à regarder ou à suivre. */
export const isOpen = (o: Observation) => o.status === 'new' || o.status === 'to_review' || o.status === 'monitoring';

export const byDateDesc = <T extends { startedAt?: string; createdAt: string }>(a: T, b: T) =>
  (b.startedAt ?? b.createdAt).localeCompare(a.startedAt ?? a.createdAt);

export const observationTime = (o: Observation) => o.createdAt;

/** Rayon par défaut (m) pour rapprocher des observations d'une « même zone ». */
export const SAME_ZONE_RADIUS_M = 25;

/**
 * Observations de la même zone, de la plus récente à la plus ancienne (hors l'observation elle-même).
 * - Même parcelle obligatoire.
 * - Si les deux positions sont connues : distance ≤ rayon + incertitudes (une position approximative élargit la zone).
 * - Si l'une des positions manque : on ne prétend pas qu'elles sont au même endroit → exclue.
 */
export function sameZone(target: Observation, all: Observation[], radius = SAME_ZONE_RADIUS_M): Observation[] {
  if (!target.position) return [];
  return all
    .filter((o) => o.id !== target.id && o.parcelId === target.parcelId && o.position)
    .filter((o) => distanceMeters(target.position!, o.position!) <= radius + (target.positionUncertaintyMeters ?? 0) + (o.positionUncertaintyMeters ?? 0))
    .sort((a, b) => observationTime(b).localeCompare(observationTime(a)));
}

export type AlertKind = 'mission_failed' | 'mission_review' | 'mission_stuck' | 'important_observation' | 'new_observations';
export interface AppAlert { kind: AlertKind; severity: 'critical' | 'warning' | 'info'; count: number; refId?: string }

/** Une mission « envoyée/en cours » depuis plus de 24 h est signalée comme non traitée. */
export const STUCK_AFTER_MS = 24 * 3600 * 1000;
export const IMPORTANT_CONFIDENCE = 0.8;

export function buildAlerts(missions: Mission[], observations: Observation[], now: Date = new Date()): AppAlert[] {
  const alerts: AppAlert[] = [];
  const failed = missions.filter((m) => m.status === 'failed');
  if (failed.length) alerts.push({ kind: 'mission_failed', severity: 'critical', count: failed.length, refId: failed[0].id });
  const stuck = missions.filter((m) => ['transferring', 'uploaded', 'validating', 'processing'].includes(m.status) && now.getTime() - Date.parse(m.startedAt) > STUCK_AFTER_MS);
  if (stuck.length) alerts.push({ kind: 'mission_stuck', severity: 'warning', count: stuck.length, refId: stuck[0].id });
  const review = missions.filter((m) => m.status === 'review_required');
  if (review.length) alerts.push({ kind: 'mission_review', severity: 'warning', count: review.length, refId: review[0].id });
  const fresh = observations.filter((o) => o.status === 'new');
  const important = fresh.filter((o) => o.confidence >= IMPORTANT_CONFIDENCE);
  if (important.length) alerts.push({ kind: 'important_observation', severity: 'warning', count: important.length, refId: important[0].id });
  if (fresh.length) alerts.push({ kind: 'new_observations', severity: 'info', count: fresh.length });
  return alerts;
}

/** Mission la plus récente (début de vol). */
export function latestMission(missions: Mission[]): Mission | undefined {
  return [...missions].sort(byDateDesc)[0];
}

export function missionDurationMinutes(m: Mission): number | null {
  if (!m.endedAt) return null;
  return Math.max(0, Math.round((Date.parse(m.endedAt) - Date.parse(m.startedAt)) / 60000));
}

/** Précision d'une position : la position du drone n'est JAMAIS présentée comme celle de la plante. */
export type PositionQuality = 'plant_estimate' | 'drone_only' | 'unknown';
export function positionQuality(o: Observation): PositionQuality {
  if (!o.position) return 'unknown';
  return o.positionSource === 'plant_estimate' && o.positionUncertaintyMeters !== undefined ? 'plant_estimate' : 'drone_only';
}

/** Rayon (m) à dessiner autour d'une observation : incertitude connue, sinon rayon prudent pour une position de drone. */
export const DRONE_ONLY_RADIUS_M = 30;
export function uncertaintyRadius(o: Observation): number {
  return positionQuality(o) === 'plant_estimate' ? o.positionUncertaintyMeters! : o.positionUncertaintyMeters ?? DRONE_ONLY_RADIUS_M;
}

/* ---------- Filtres, synthèses et guidage (espace agriculteur) ---------- */

/** `open` : à suivre (nouvelles, à examiner, en suivi) ; `examine` : nouvelles ou à examiner ; `verified` : validées par le personnel. */
export type StatusFilter = 'open' | 'all' | 'examine' | 'verified';
export interface ObsFilters {
  status: StatusFilter;
  /** Identifiant de parcelle, ou vide pour toutes. */
  parcelId: string;
  /** Culture (texte exact de la parcelle), ou vide. */
  crop: string;
  /** Catégorie d'anomalie (code de symptôme), ou vide. */
  symptom: string;
  /** Bornes de date AAAA-MM-JJ (incluses, en UTC), ou vide. */
  from: string;
  to: string;
}
export const DEFAULT_OBS_FILTERS: ObsFilters = { status: 'open', parcelId: '', crop: '', symptom: '', from: '', to: '' };

const STATUS_MATCH: Record<StatusFilter, (o: Observation) => boolean> = {
  open: isOpen,
  all: () => true,
  examine: (o) => o.status === 'new' || o.status === 'to_review',
  verified: (o) => o.status === 'verified',
};

/** Observations filtrées, de la plus récente à la plus ancienne. */
export function filterObservations(list: Observation[], f: ObsFilters, parcels: Array<Pick<Parcel, 'id' | 'crop'>>): Observation[] {
  const cropOf = new Map(parcels.map((p) => [p.id, p.crop]));
  return list
    .filter((o) => STATUS_MATCH[f.status](o))
    .filter((o) => !f.parcelId || o.parcelId === f.parcelId)
    .filter((o) => !f.crop || cropOf.get(o.parcelId) === f.crop)
    .filter((o) => !f.symptom || o.symptom === f.symptom)
    .filter((o) => !f.from || o.createdAt.slice(0, 10) >= f.from)
    .filter((o) => !f.to || o.createdAt.slice(0, 10) <= f.to)
    .sort((a, b) => observationTime(b).localeCompare(observationTime(a)));
}

/** Nombre de filtres actifs en plus du statut (pour l'afficher et proposer « Réinitialiser »). */
export function activeFilterCount(f: ObsFilters): number {
  return [f.parcelId, f.crop, f.symptom, f.from, f.to].filter(Boolean).length;
}

/** Suivi d'une parcelle : `attention` (observation nouvelle), `monitoring` (à examiner ou en suivi), `clear` (rien d'ouvert). */
export type TrackingStatus = 'attention' | 'monitoring' | 'clear';
export interface ParcelSummary {
  total: number;
  open: number;
  /** Vérifiées ou réglées. */
  treated: number;
  last?: Observation;
  tracking: TrackingStatus;
}
export function summarizeParcel(parcelId: string, observations: Observation[]): ParcelSummary {
  const mine = observations.filter((o) => o.parcelId === parcelId).sort((a, b) => observationTime(b).localeCompare(observationTime(a)));
  const tracking: TrackingStatus = mine.some((o) => o.status === 'new') ? 'attention' : mine.some(isOpen) ? 'monitoring' : 'clear';
  return { total: mine.length, open: mine.filter(isOpen).length, treated: mine.filter((o) => o.status === 'verified' || o.status === 'resolved').length, last: mine[0], tracking };
}

/** Cultures suivies : une entrée par culture, avec le nombre de parcelles et la surface cumulée. */
export function cropsOf(parcels: Array<Pick<Parcel, 'crop' | 'areaSquareMeters'>>): Array<{ crop: string; parcels: number; areaSquareMeters: number }> {
  const m = new Map<string, { crop: string; parcels: number; areaSquareMeters: number }>();
  for (const p of parcels) {
    const e = m.get(p.crop) ?? { crop: p.crop, parcels: 0, areaSquareMeters: 0 };
    e.parcels += 1; e.areaSquareMeters += p.areaSquareMeters;
    m.set(p.crop, e);
  }
  return [...m.values()].sort((a, b) => b.areaSquareMeters - a.areaSquareMeters);
}

/** Teinte d'un marqueur de carte d'après le statut de l'observation. */
export function markerTone(o: Observation): 'alert' | 'ok' | 'done' {
  if (o.status === 'new' || o.status === 'to_review') return 'alert';
  if (o.status === 'monitoring' || o.status === 'verified') return 'ok';
  return 'done';
}

/**
 * Le guidage n'est « réel » que si l'observation a une position ET que cette position n'est pas fictive.
 * `demo` : coordonnées de démonstration (la direction peut être simulée, jamais présentée comme réelle).
 */
export type GuidanceMode = 'real' | 'demo' | 'unavailable';
export function guidanceMode(o: Observation): GuidanceMode {
  if (!o.position) return 'unavailable';
  return o.origin === 'demo' ? 'demo' : 'real';
}

/** Regroupement des états de mission pour le filtre de l'espace agriculteur (les états eux-mêmes restent ceux du projet). */
export type MissionGroup = 'pending' | 'review' | 'done' | 'failed';
export const MISSION_GROUPS: MissionGroup[] = ['pending', 'review', 'done', 'failed'];
export function missionGroup(m: Pick<Mission, 'status'>): MissionGroup {
  switch (m.status) {
    case 'completed': return 'done';
    case 'failed': return 'failed';
    case 'review_required': return 'review';
    default: return 'pending';
  }
}
