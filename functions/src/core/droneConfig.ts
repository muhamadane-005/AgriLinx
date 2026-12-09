import { DomainError } from './errors';
export type DroneClock = 'integrated_gnss' | 'rtc' | 'to_verify';
export type DroneConfigStatus = 'awaiting_config' | 'to_test' | 'verified';
const DRONE_CLOCKS: DroneClock[] = ['integrated_gnss', 'rtc', 'to_verify'];
const DRONE_CONFIG_STATUSES: DroneConfigStatus[] = ['awaiting_config', 'to_test', 'verified'];

// COPIE de web/src/domain/droneConfig.ts — toute modification doit être faite dans les deux (voir docs/ARCHITECTURE.md).
export interface DroneConfigFields {
  camera?: string; gpsModule?: string; clock?: DroneClock; configStatus?: DroneConfigStatus; notes?: string;
}

const MAX_TEXT = 120;
const MAX_NOTES = 500;

function text(label: string, value: unknown, max: number): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new DomainError('invalid', `${label} : texte attendu`);
  const v = value.trim();
  if (v.length > max) throw new DomainError('invalid', `${label} : ${max} caractères au maximum`);
  return v || undefined;
}

/** Valide et nettoie la configuration d'un drone ; les champs vides sont supprimés. Aucun secret ne doit y figurer. */
export function normalizeDroneConfig(input: unknown): DroneConfigFields {
  if (typeof input !== 'object' || input === null) throw new DomainError('invalid', 'Configuration du drone invalide');
  const i = input as Record<string, unknown>;
  const out: DroneConfigFields = {};
  const camera = text('Caméra', i.camera, MAX_TEXT);
  const gpsModule = text('Module GPS', i.gpsModule, MAX_TEXT);
  const notes = text('Notes', i.notes, MAX_NOTES);
  if (camera) out.camera = camera;
  if (gpsModule) out.gpsModule = gpsModule;
  if (notes) out.notes = notes;
  if (i.clock !== undefined && i.clock !== '') {
    if (!DRONE_CLOCKS.includes(i.clock as DroneClock)) throw new DomainError('invalid', 'Source de date et d\'heure inconnue');
    out.clock = i.clock as DroneClock;
  }
  if (i.configStatus !== undefined && i.configStatus !== '') {
    if (!DRONE_CONFIG_STATUSES.includes(i.configStatus as DroneConfigStatus)) throw new DomainError('invalid', 'État de configuration inconnu');
    out.configStatus = i.configStatus as DroneConfigStatus;
  }
  return out;
}
