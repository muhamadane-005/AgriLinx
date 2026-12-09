/**
 * Manifeste de mission AgriLYNX, format « agrilynx-mission » version 1.x (documenté dans docs/SYNC.md).
 * C'est le format cible de la PLATEFORME : le drone réel, ou son adaptateur, devra produire (ou convertir vers) ce format.
 * Il ne décrit aucun protocole matériel.
 */
export const MANIFEST_FORMAT = 'agrilynx-mission';
export const SUPPORTED_MAJOR = 1;

export type FileRole = 'video' | 'telemetry' | 'metadata';
export const FILE_ROLES: FileRole[] = ['video', 'telemetry', 'metadata'];

export interface ManifestFile { path: string; role: FileRole; sizeBytes: number; sha256: string }
export interface ManifestV1 {
  format: typeof MANIFEST_FORMAT;
  version: string;
  missionId: string;
  droneId: string;
  /** UTC, ISO 8601. */
  startedAt: string;
  endedAt: string;
  status: 'recorded';
  camera: { model: string; resolution?: string; fps?: number };
  time: { reference: 'UTC'; cameraClockOffsetMs?: number; gpsSynchronised?: boolean };
  files: ManifestFile[];
}

export interface Issue { code: string; params?: Record<string, string | number> }
export type ManifestResult = { ok: true; manifest: ManifestV1; warnings: Issue[] } | { ok: false; errors: Issue[] };

const MISSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$/;
const DRONE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export const validPath = (p: string) =>
  p.length > 0 && p.length <= 200 && !p.startsWith('/') && !p.includes('\\') && !/^[A-Za-z]:/.test(p) && p.split('/').every((s) => s !== '' && s !== '.' && s !== '..');

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Analyse et valide un manifeste : toutes les erreurs sont renvoyées d'un coup (codes traduits par l'interface). */
export function parseManifest(text: string): ManifestResult {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, errors: [{ code: 'manifest_unreadable' }] }; }
  if (!isObj(raw)) return { ok: false, errors: [{ code: 'manifest_not_object' }] };
  const errors: Issue[] = []; const warnings: Issue[] = [];

  if (raw.format !== MANIFEST_FORMAT) errors.push({ code: 'bad_format' });
  const vm = typeof raw.version === 'string' ? /^(\d+)\.(\d+)$/.exec(raw.version) : null;
  if (!vm) errors.push({ code: 'bad_version' });
  else if (Number(vm[1]) !== SUPPORTED_MAJOR) errors.push({ code: 'unsupported_version', params: { version: String(raw.version) } });
  else if (Number(vm[2]) > 0) warnings.push({ code: 'newer_minor', params: { version: String(raw.version) } });

  if (typeof raw.missionId !== 'string' || !MISSION_ID.test(raw.missionId)) errors.push({ code: 'bad_mission_id' });
  if (typeof raw.droneId !== 'string' || !DRONE_ID.test(raw.droneId)) errors.push({ code: 'bad_drone_id' });
  const okDate = (v: unknown) => typeof v === 'string' && ISO_UTC.test(v) && !Number.isNaN(Date.parse(v));
  const sOk = okDate(raw.startedAt), eOk = okDate(raw.endedAt);
  if (!sOk) errors.push({ code: 'bad_start' });
  if (!eOk) errors.push({ code: 'bad_end' });
  if (sOk && eOk && Date.parse(raw.endedAt as string) <= Date.parse(raw.startedAt as string)) errors.push({ code: 'end_before_start' });
  if (raw.status !== 'recorded') errors.push({ code: 'bad_status' });

  const cam = raw.camera;
  if (!isObj(cam) || typeof cam.model !== 'string' || !cam.model.trim()) errors.push({ code: 'bad_camera' });
  const tm = raw.time;
  if (!isObj(tm) || tm.reference !== 'UTC') errors.push({ code: 'bad_time_reference' });
  else if (tm.gpsSynchronised === false) warnings.push({ code: 'gps_not_synchronised' });

  const files: ManifestFile[] = [];
  if (!Array.isArray(raw.files) || raw.files.length === 0) errors.push({ code: 'no_files' });
  else {
    const seen = new Set<string>();
    raw.files.forEach((f, i) => {
      if (!isObj(f)) { errors.push({ code: 'bad_file_entry', params: { index: i + 1 } }); return; }
      const path = typeof f.path === 'string' ? f.path : '';
      if (!validPath(path)) { errors.push({ code: 'bad_file_path', params: { path: path || `#${i + 1}` } }); return; }
      if (seen.has(path)) errors.push({ code: 'duplicate_path', params: { path } }); seen.add(path);
      if (!FILE_ROLES.includes(f.role as FileRole)) errors.push({ code: 'bad_role', params: { path } });
      if (!Number.isSafeInteger(f.sizeBytes) || (f.sizeBytes as number) < 0) errors.push({ code: 'bad_size', params: { path } });
      if (typeof f.sha256 !== 'string' || !HEX64.test(f.sha256)) errors.push({ code: 'bad_hash', params: { path } });
      files.push({ path, role: f.role as FileRole, sizeBytes: f.sizeBytes as number, sha256: f.sha256 as string });
    });
    if (!files.some((f) => f.role === 'video')) errors.push({ code: 'missing_video' });
    if (!files.some((f) => f.role === 'telemetry')) errors.push({ code: 'missing_telemetry' });
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, manifest: raw as unknown as ManifestV1, warnings };
}
