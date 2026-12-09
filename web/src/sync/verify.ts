import { distanceMeters, ringCenter } from '../geo/area';
import type { Drone, Parcel } from '../domain/types';
import { hashFile, type FileLike } from './files';
import { parseManifest, type FileRole, type Issue, type ManifestV1 } from './manifest';
import { resolveFile, type MissionPackage } from './package';
import { parseTelemetry, type TelemetrySummary } from './telemetry';

export type CheckId = 'manifest' | 'files' | 'integrity' | 'drone' | 'owner' | 'time' | 'location';
export const CHECK_ORDER: CheckId[] = ['manifest', 'files', 'integrity', 'drone', 'owner', 'time', 'location'];
export type CheckStatus = 'pending' | 'ok' | 'warn' | 'fail' | 'skipped';
export interface CheckResult { id: CheckId; status: CheckStatus; issues: Issue[] }
export type FileStatus = 'pending' | 'hashing' | 'ok' | 'missing' | 'size' | 'mismatch';
export interface FileReport { path: string; role: FileRole; expectedSize: number; actualSize?: number; hashed: number; status: FileStatus }

export interface VerifyReport {
  manifest?: ManifestV1;
  checks: CheckResult[];
  files: FileReport[];
  /** Aucune vérification en échec : le transfert est autorisé. */
  ok: boolean;
  done: boolean;
  drone?: Pick<Drone, 'id' | 'agrilynxId'>;
  clientId?: string;
  telemetry?: TelemetrySummary;
  warnings: Issue[];
}

export interface VerifyContext {
  drones: Array<Pick<Drone, 'id' | 'agrilynxId' | 'status' | 'clientId'>>;
  parcels: Array<Pick<Parcel, 'clientId' | 'ring'>>;
  now?: number;
}

/** Une mission dont le centre de trajectoire est à plus de 5 km de toutes les parcelles du client est suspecte. */
export const FAR_FROM_FARM_M = 5000;
const MAX_TELEMETRY_BYTES = 50 * 1024 * 1024;
const MAX_MISSION_MS = 6 * 3600_000;

/**
 * Vérifie un dossier de mission AVANT tout envoi : manifeste, présence et taille des fichiers, intégrité SHA-256,
 * identité et propriétaire du drone, cohérence temporelle, cohérence de localisation. Aucun fichier n'est modifié.
 * Le serveur refera ses propres contrôles (sa confiance ne repose jamais sur ceux-ci).
 */
export async function verifyPackage(pkg: MissionPackage, ctx: VerifyContext, onUpdate: (r: VerifyReport) => void = () => {}, signal?: AbortSignal): Promise<VerifyReport> {
  const checks = new Map<CheckId, CheckResult>(CHECK_ORDER.map((id) => [id, { id, status: 'pending', issues: [] }]));
  const r: VerifyReport = { checks: [], files: [], ok: false, done: false, warnings: [] };
  // Les objets de `r.files` sont modifiés sur place pendant la vérification : l'interface reçoit toujours des copies.
  const snapshot = (): VerifyReport => ({ ...r, checks: CHECK_ORDER.map((id) => ({ ...checks.get(id)!, issues: [...checks.get(id)!.issues] })), files: r.files.map((f) => ({ ...f })), warnings: [...r.warnings] });
  const publish = () => { r.checks = snapshot().checks; onUpdate(snapshot()); };
  const set = (id: CheckId, status: CheckStatus, issues: Issue[] = []) => { checks.set(id, { id, status, issues }); publish(); };
  const skipRest = (from: CheckId) => { for (const id of CHECK_ORDER.slice(CHECK_ORDER.indexOf(from))) if (checks.get(id)!.status === 'pending') checks.set(id, { id, status: 'skipped', issues: [] }); };
  const finish = () => { skipRest('manifest'); r.ok = ![...checks.values()].some((c) => c.status === 'fail'); r.done = true; publish(); return r; };

  // 1. Manifeste
  const mf = pkg.files.get('manifest.json');
  if (!mf) { set('manifest', 'fail', [{ code: 'manifest_missing' }]); return finish(); }
  const parsed = parseManifest(await mf.text());
  if (!parsed.ok) { set('manifest', 'fail', parsed.errors); return finish(); }
  const m = parsed.manifest; r.manifest = m; r.warnings.push(...parsed.warnings);
  r.files = m.files.map((f) => ({ path: f.path, role: f.role, expectedSize: f.sizeBytes, hashed: 0, status: 'pending' as FileStatus }));
  set('manifest', parsed.warnings.length ? 'warn' : 'ok', parsed.warnings);

  // 2. Présence et taille
  const found = new Map<string, FileLike>();
  const issues: Issue[] = [];
  for (const f of r.files) {
    const file = resolveFile(pkg, f.path);
    if (!file) { f.status = 'missing'; issues.push({ code: 'file_missing', params: { path: f.path } }); continue; }
    f.actualSize = file.size;
    if (file.size !== f.expectedSize) { f.status = 'size'; issues.push({ code: 'file_size', params: { path: f.path, expected: f.expectedSize, actual: file.size } }); continue; }
    found.set(f.path, file);
  }
  set('files', issues.length ? 'fail' : 'ok', issues);

  // 3. Intégrité (SHA-256, lecture par morceaux)
  const integrity: Issue[] = [];
  for (const mfFile of m.files) {
    const file = found.get(mfFile.path); const rep = r.files.find((x) => x.path === mfFile.path)!;
    if (!file) continue;
    rep.status = 'hashing'; publish();
    const sum = await hashFile(file, (d) => { rep.hashed = d; publish(); }, signal);
    rep.status = sum === mfFile.sha256 ? 'ok' : 'mismatch';
    if (rep.status === 'mismatch') integrity.push({ code: 'hash_mismatch', params: { path: mfFile.path } });
  }
  set('integrity', integrity.length ? 'fail' : issues.length ? 'skipped' : 'ok', integrity);

  // 4-5. Drone et propriétaire
  const drone = ctx.drones.find((d) => d.id === m.droneId || d.agrilynxId === m.droneId);
  if (!drone) { set('drone', 'fail', [{ code: 'drone_unknown', params: { id: m.droneId } }]); set('owner', 'skipped'); }
  else {
    r.drone = { id: drone.id, agrilynxId: drone.agrilynxId };
    if (drone.status !== 'associated') set('drone', 'fail', [{ code: 'drone_not_associated', params: { id: drone.id } }]);
    else set('drone', 'ok');
    if (drone.clientId) { r.clientId = drone.clientId; set('owner', drone.status === 'associated' ? 'ok' : 'skipped'); }
    else set('owner', 'fail', [{ code: 'drone_no_owner', params: { id: drone.id } }]);
  }

  // 6-7. Cohérence temporelle et localisation (télémétrie)
  const timeIssues: Issue[] = []; const timeWarn: Issue[] = [];
  const now = ctx.now ?? Date.now();
  if (Date.parse(m.endedAt) > now + 5 * 60_000) timeIssues.push({ code: 'mission_in_future' });
  if (Date.parse(m.endedAt) - Date.parse(m.startedAt) > MAX_MISSION_MS) timeWarn.push({ code: 'mission_very_long' });
  let center: { lat: number; lng: number } | undefined;
  const telFiles = m.files.filter((f) => f.role === 'telemetry');
  for (const tf of telFiles) {
    const file = found.get(tf.path);
    if (!file) continue;
    if (file.size > MAX_TELEMETRY_BYTES) { timeWarn.push({ code: 'telemetry_too_large', params: { path: tf.path } }); continue; }
    const t = parseTelemetry(await file.text(), m);
    timeIssues.push(...t.errors); timeWarn.push(...t.warnings);
    if (t.summary) { r.telemetry = t.summary; center = t.summary.center; }
  }
  set('time', timeIssues.length ? 'fail' : timeWarn.length ? 'warn' : found.size === 0 ? 'skipped' : 'ok', [...timeIssues, ...timeWarn]);

  const parcels = ctx.parcels.filter((p) => p.clientId === r.clientId && p.ring.length);
  if (!center || !parcels.length) set('location', 'skipped', center ? [{ code: 'no_parcels' }] : []);
  else {
    const nearest = Math.min(...parcels.map((p) => distanceMeters(center!, ringCenter(p.ring))));
    set('location', nearest > FAR_FROM_FARM_M ? 'warn' : 'ok', nearest > FAR_FROM_FARM_M ? [{ code: 'far_from_farm', params: { km: Math.round(nearest / 100) / 10 } }] : []);
  }
  return finish();
}
