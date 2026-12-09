import { memFile } from './files';
import type { ManifestV1 } from './manifest';
import type { MissionPackage } from './package';
import { sha256Bytes } from './sha256';

/**
 * Adaptateur SIMULÉ : fabrique des dossiers de mission de démonstration. Les « vidéos » sont des octets pseudo-aléatoires
 * (pas de vraie vidéo), la trajectoire est inventée près du point de démonstration. Jamais présenté comme un vrai drone.
 */
export type SimVariant = 'ok' | 'corrupted' | 'badtime' | 'unknown_drone';
export const SIM_VARIANTS: SimVariant[] = ['ok', 'corrupted', 'badtime', 'unknown_drone'];
export const SIM_DRONE_ID = 'AGL-000001';

function pseudoRandomBytes(n: number, seed: number): Uint8Array {
  const out = new Uint8Array(n); let x = seed >>> 0 || 1;
  for (let i = 0; i < n; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; out[i] = x & 255; }
  return out;
}

export function createSimulatedPackage(variant: SimVariant, now = Date.now()): MissionPackage {
  const start = now - 3600_000, end = start + 12 * 60_000;
  const stamp = new Date(now).toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const missionId = `DEMO-${stamp}-${Math.random().toString(36).slice(2, 6)}-${variant}`;
  // Trajectoire en « tondeuse » autour de (14.1 N, 15.55 O), un point toutes les 6 s.
  const shift = variant === 'badtime' ? 3 * 3600_000 : 0;
  const lines: string[] = [];
  for (let i = 0; i < 120; i++) {
    const row = Math.floor(i / 20), col = i % 20, dir = row % 2 ? 19 - col : col;
    lines.push(JSON.stringify({ t: new Date(start + i * 6000 + shift).toISOString(), lat: 14.0995 + row * 0.0002, lng: -15.5505 + dir * 0.00005, alt: 40, heading: row % 2 ? 270 : 90, accuracy: 2.5 }));
  }
  const telemetry = new TextEncoder().encode(lines.join('\n'));
  const video = pseudoRandomBytes(2_600_000, 7919 + variant.length);
  const meta = new TextEncoder().encode(JSON.stringify({ note: 'FICHIER DE DÉMONSTRATION — aucune caméra réelle' }));
  const entry = (path: string, role: 'video' | 'telemetry' | 'metadata', data: Uint8Array) => ({ path, role, sizeBytes: data.length, sha256: sha256Bytes(data) });
  const manifest: ManifestV1 = {
    format: 'agrilynx-mission', version: '1.0', missionId, droneId: variant === 'unknown_drone' ? 'AGL-999999' : SIM_DRONE_ID,
    startedAt: new Date(start).toISOString(), endedAt: new Date(end).toISOString(), status: 'recorded',
    camera: { model: 'SIMULÉ — pas de caméra réelle', resolution: '1920x1080', fps: 30 }, time: { reference: 'UTC', gpsSynchronised: true },
    files: [entry('video/flight.demo.bin', 'video', video), entry('telemetry/track.jsonl', 'telemetry', telemetry), entry('metadata/camera.json', 'metadata', meta)],
  };
  if (variant === 'corrupted') video[1000] = video[1000]! ^ 0xff; // octet altéré APRÈS le calcul de l'empreinte
  return {
    label: missionId, origin: 'simulated',
    files: new Map([
      ['manifest.json', memFile('manifest.json', JSON.stringify(manifest, null, 2))],
      ['video/flight.demo.bin', memFile('flight.demo.bin', video)],
      ['telemetry/track.jsonl', memFile('track.jsonl', telemetry)],
      ['metadata/camera.json', memFile('camera.json', meta)],
    ]),
  };
}
