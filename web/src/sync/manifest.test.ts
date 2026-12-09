import { parseManifest, validPath } from './manifest';
import { parseTelemetry } from './telemetry';
import { memFile } from './files';
import { packagesFromPicked, resolveFile } from './package';

const H = 'a'.repeat(64);
const base = () => ({
  format: 'agrilynx-mission', version: '1.0', missionId: 'MIS-20261207-001', droneId: 'AGL-000001',
  startedAt: '2026-12-07T08:00:00Z', endedAt: '2026-12-07T08:20:00Z', status: 'recorded',
  camera: { model: 'Caméra X' }, time: { reference: 'UTC' },
  files: [{ path: 'video/a.mp4', role: 'video', sizeBytes: 10, sha256: H }, { path: 'telemetry/t.jsonl', role: 'telemetry', sizeBytes: 5, sha256: H }],
});
const codes = (r: ReturnType<typeof parseManifest>) => (r.ok ? [] : r.errors.map((e) => e.code));

describe('manifeste v1', () => {
  it('accepte un manifeste valide', () => {
    const r = parseManifest(JSON.stringify(base()));
    expect(r.ok).toBe(true);
  });
  it('refuse un JSON illisible ou qui n\'est pas un objet', () => {
    expect(codes(parseManifest('{oups'))).toEqual(['manifest_unreadable']);
    expect(codes(parseManifest('[]'))).toEqual(['manifest_not_object']);
  });
  it('signale toutes les erreurs d\'un coup, avec un code précis', () => {
    const m = base() as Record<string, unknown>;
    m.format = 'autre'; m.version = '2.0'; m.missionId = 'x'; m.droneId = ''; m.startedAt = 'hier'; m.endedAt = '2026-12-07T08:00:00Z'; m.status = 'done'; m.camera = {}; m.time = { reference: 'local' }; m.files = [];
    expect(codes(parseManifest(JSON.stringify(m)))).toEqual(expect.arrayContaining(['bad_format', 'unsupported_version', 'bad_mission_id', 'bad_drone_id', 'bad_start', 'bad_status', 'bad_camera', 'bad_time_reference', 'no_files']));
  });
  it('fin avant début ; version mineure plus récente = avertissement seulement', () => {
    const m = base(); m.endedAt = '2026-12-07T07:00:00Z';
    expect(codes(parseManifest(JSON.stringify(m)))).toContain('end_before_start');
    const n = base(); n.version = '1.3';
    const r = parseManifest(JSON.stringify(n));
    expect(r.ok && r.warnings.map((w) => w.code)).toEqual(['newer_minor']);
  });
  it('contrôle les entrées de fichiers : chemin sûr, doublon, rôle, taille, empreinte, vidéo et télémétrie requises', () => {
    const m = base();
    m.files = [
      { path: '../evil.mp4', role: 'video', sizeBytes: 1, sha256: H }, { path: 'v/a.mp4', role: 'film', sizeBytes: -1, sha256: 'zz' },
      { path: 'v/a.mp4', role: 'video', sizeBytes: 1, sha256: H },
    ] as never;
    expect(codes(parseManifest(JSON.stringify(m)))).toEqual(expect.arrayContaining(['bad_file_path', 'bad_role', 'bad_size', 'bad_hash', 'duplicate_path', 'missing_telemetry']));
    expect(['a/b.mp4', 'b.mp4'].every(validPath)).toBe(true);
    expect(['/abs', 'a//b', 'a\\b', 'C:/x', '', './a', 'a/..'].some(validPath)).toBe(false);
  });
});

describe('télémétrie', () => {
  const win = { startedAt: '2026-12-07T08:00:00Z', endedAt: '2026-12-07T08:10:00Z' };
  const line = (t: string, extra = '"accuracy":2') => `{"t":"${t}","lat":14.1,"lng":-15.55,${extra}}`;
  it('résume une télémétrie cohérente', () => {
    const r = parseTelemetry([line('2026-12-07T08:00:01Z'), line('2026-12-07T08:05:00Z')].join('\n'), win);
    expect(r.errors).toEqual([]);
    expect(r.summary).toMatchObject({ points: 2, withAccuracy: 2 });
  });
  it('détecte lignes illisibles, désordre, hors fenêtre, coordonnées impossibles, trop court', () => {
    expect(parseTelemetry('{"t":"x"}\n' + line('2026-12-07T08:00:01Z'), win).errors.map((e) => e.code)).toEqual(expect.arrayContaining(['telemetry_bad_lines', 'telemetry_too_short']));
    expect(parseTelemetry([line('2026-12-07T08:05:00Z'), line('2026-12-07T08:01:00Z')].join('\n'), win).errors.map((e) => e.code)).toContain('telemetry_not_ordered');
    expect(parseTelemetry([line('2026-12-07T09:30:00Z'), line('2026-12-07T09:31:00Z')].join('\n'), win).errors.map((e) => e.code)).toContain('telemetry_outside_window');
    expect(parseTelemetry('{"t":"2026-12-07T08:01:00Z","lat":95,"lng":0}\n' + line('2026-12-07T08:02:00Z'), win).errors.map((e) => e.code)).toContain('telemetry_bad_lines');
  });
  it('avertit si la précision manque', () => {
    const r = parseTelemetry([line('2026-12-07T08:00:01Z', '"alt":1'), line('2026-12-07T08:05:00Z')].join('\n'), win);
    expect(r.warnings.map((w) => w.code)).toEqual(['telemetry_no_accuracy']);
  });
});

describe('import manuel', () => {
  const f = (path: string) => Object.assign(memFile(path.split('/').pop()!, 'x'), { webkitRelativePath: path });
  it('regroupe par dossier contenant manifest.json, chemins relatifs à la racine de chaque mission', () => {
    const pk = packagesFromPicked([f('carte/M1/manifest.json'), f('carte/M1/video/a.mp4'), f('carte/M2/manifest.json'), f('carte/M2/telemetry/t.jsonl'), f('carte/autre.txt')]);
    expect(pk.map((p) => p.label)).toEqual(['M1', 'M2']);
    expect([...pk[0]!.files.keys()].sort()).toEqual(['manifest.json', 'video/a.mp4']);
    expect([...pk[1]!.files.keys()].sort()).toEqual(['manifest.json', 'telemetry/t.jsonl']);
  });
  it('sélection à plat : retrouve les fichiers par nom s\'il est unique', () => {
    const [p] = packagesFromPicked([memFile('manifest.json', '{}'), memFile('a.mp4', 'v'), memFile('t.jsonl', 't')]);
    expect(resolveFile(p!, 'video/a.mp4')).toBeDefined();
    expect(resolveFile(p!, 'video/absent.mp4')).toBeUndefined();
  });
  it('sans manifeste : un seul paquet (la vérification le signalera)', () => {
    expect(packagesFromPicked([f('dossier/a.mp4')])).toHaveLength(1);
  });
});
