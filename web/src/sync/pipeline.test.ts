import { createDemoUploadTarget } from './demoTarget';
import { memFile } from './files';
import type { MissionPackage } from './package';
import { createSimulatedPackage, type SimVariant } from './simulated';
import { runTransfer, TransferError, type UploadTarget } from './transfer';
import { verifyPackage, type VerifyContext } from './verify';
import { closeRing } from '../geo/types';

const ring = closeRing([{ lng: -15.5505, lat: 14.0995 }, { lng: -15.5495, lat: 14.0995 }, { lng: -15.5495, lat: 14.1005 }, { lng: -15.5505, lat: 14.1005 }]);
const ctx = (over: Partial<VerifyContext> = {}): VerifyContext => ({
  drones: [{ id: 'AGL-000001', agrilynxId: 'AGL-000001', status: 'associated', clientId: 'c1' }, { id: 'AGL-000002', agrilynxId: 'AGL-000002', status: 'in_stock' }],
  parcels: [{ clientId: 'c1', ring }], ...over,
});
const statusOf = (r: Awaited<ReturnType<typeof verifyPackage>>) => Object.fromEntries(r.checks.map((c) => [c.id, c.status]));
const sim = (v: SimVariant) => createSimulatedPackage(v, Date.parse('2026-12-07T10:00:00Z'));
const NOW = Date.parse('2026-12-07T10:30:00Z');

describe('vérification d\'une mission avant envoi', () => {
  it('mission simulée valide : toutes les vérifications passent, le transfert est autorisé', async () => {
    const r = await verifyPackage(sim('ok'), ctx({ now: NOW }));
    expect(statusOf(r)).toEqual({ manifest: 'ok', files: 'ok', integrity: 'ok', drone: 'ok', owner: 'ok', time: 'ok', location: 'ok' });
    expect(r.ok).toBe(true);
    expect(r.clientId).toBe('c1');
    expect(r.telemetry?.points).toBe(120);
    expect(r.files.every((f) => f.status === 'ok')).toBe(true);
  });

  it('fichier altéré : l\'intégrité échoue et désigne le fichier', async () => {
    const r = await verifyPackage(sim('corrupted'), ctx({ now: NOW }));
    expect(r.ok).toBe(false);
    expect(r.checks.find((c) => c.id === 'integrity')!.issues).toEqual([{ code: 'hash_mismatch', params: { path: 'video/flight.demo.bin' } }]);
    expect(r.files.find((f) => f.path === 'video/flight.demo.bin')!.status).toBe('mismatch');
  });

  it('télémétrie hors de la fenêtre de la mission : cohérence temporelle en échec', async () => {
    const r = await verifyPackage(sim('badtime'), ctx({ now: NOW }));
    expect(statusOf(r).integrity).toBe('ok'); // les fichiers sont intacts, c'est le contenu qui est incohérent
    expect(statusOf(r).time).toBe('fail');
    expect(r.checks.find((c) => c.id === 'time')!.issues[0]!.code).toBe('telemetry_outside_window');
    expect(r.ok).toBe(false);
  });

  it('drone inconnu, non associé, ou mission datée du futur', async () => {
    const unknown = await verifyPackage(sim('unknown_drone'), ctx({ now: NOW }));
    expect(statusOf(unknown)).toMatchObject({ drone: 'fail', owner: 'skipped' });
    expect(unknown.ok).toBe(false);
    const stock = await verifyPackage(sim('ok'), ctx({ now: NOW, drones: [{ id: 'AGL-000001', agrilynxId: 'AGL-000001', status: 'in_stock', clientId: 'c1' }] }));
    expect(stock.checks.find((c) => c.id === 'drone')!.issues[0]!.code).toBe('drone_not_associated');
    const future = await verifyPackage(sim('ok'), ctx({ now: Date.parse('2026-12-07T08:00:00Z') }));
    expect(future.checks.find((c) => c.id === 'time')!.issues.map((i) => i.code)).toContain('mission_in_future');
  });

  it('trajectoire à des kilomètres de l\'exploitation : simple avertissement, le transfert reste possible', async () => {
    const far = closeRing([{ lng: -14.5, lat: 14.0 }, { lng: -14.499, lat: 14.0 }, { lng: -14.499, lat: 14.001 }]);
    const r = await verifyPackage(sim('ok'), ctx({ now: NOW, parcels: [{ clientId: 'c1', ring: far }] }));
    expect(statusOf(r).location).toBe('warn');
    expect(r.ok).toBe(true);
  });

  it('manifeste absent, fichier manquant, taille incorrecte', async () => {
    const p = sim('ok');
    const noManifest: MissionPackage = { ...p, files: new Map([...p.files].filter(([k]) => k !== 'manifest.json')) };
    const a = await verifyPackage(noManifest, ctx({ now: NOW }));
    expect(a.checks.find((c) => c.id === 'manifest')!.issues[0]!.code).toBe('manifest_missing');
    expect(a.checks.slice(1).every((c) => c.status === 'skipped')).toBe(true);

    const missing: MissionPackage = { ...p, files: new Map([...p.files].filter(([k]) => k !== 'telemetry/track.jsonl')) };
    const b = await verifyPackage(missing, ctx({ now: NOW }));
    expect(b.checks.find((c) => c.id === 'files')!.issues[0]!.code).toBe('file_missing');
    expect(b.ok).toBe(false);

    const short = new Map(p.files); short.set('metadata/camera.json', memFile('camera.json', 'court'));
    const c = await verifyPackage({ ...p, files: short }, ctx({ now: NOW }));
    expect(c.checks.find((x) => x.id === 'files')!.issues[0]).toMatchObject({ code: 'file_size', params: { path: 'metadata/camera.json' } });
  });

  it('rapporte la progression du calcul des empreintes', async () => {
    const seen: number[] = [];
    await verifyPackage(sim('ok'), ctx({ now: NOW }), (r) => { const v = r.files.find((f) => f.role === 'video'); if (v && v.status === 'hashing') seen.push(v.hashed); });
    expect(seen.length).toBeGreaterThan(1);
    expect(Math.max(...seen)).toBeGreaterThan(2_000_000);
  });
});

describe('transfert reprenable vers la réception (simulée)', () => {
  const prep = async (v: SimVariant = 'ok') => {
    const pkg = sim(v);
    const r = await verifyPackage(pkg, ctx({ now: NOW }));
    return { pkg, manifest: r.manifest! };
  };
  const fast = { retryDelayMs: 1 };

  it('envoie tout, le serveur revérifie les empreintes et confirme', async () => {
    const { pkg, manifest } = await prep();
    const target = createDemoUploadTarget();
    const seen: number[] = [];
    const receipt = await runTransfer({ pkg, manifest, target, ...fast, onProgress: (p) => seen.push(p.sentBytes) });
    expect(receipt).toMatchObject({ status: 'uploaded', verifiedFiles: 3, errors: [], simulated: true });
    expect(seen[seen.length - 1]).toBe(manifest.files.reduce((a, f) => a + f.sizeBytes, 0));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('une coupure brève est retentée automatiquement', async () => {
    const { pkg, manifest } = await prep();
    const target = createDemoUploadTarget(); target.injectNetworkFailures(2);
    expect((await runTransfer({ pkg, manifest, target, ...fast })).status).toBe('uploaded');
  });

  it('une coupure longue interrompt ; la reprise repart des octets déjà reçus, sans tout renvoyer', async () => {
    const { pkg, manifest } = await prep();
    const target = createDemoUploadTarget();
    let first = true; const calls: Array<[string, number]> = [];
    const spy: UploadTarget = { ...target, putChunk: async (s, p, o, b) => { if (first && p === 'telemetry/track.jsonl') { first = false; target.injectNetworkFailures(5); } calls.push([p, o]); return target.putChunk(s, p, o, b); } };
    await expect(runTransfer({ pkg, manifest, target: spy, ...fast })).rejects.toMatchObject({ code: 'network' });
    const before = calls.length;
    const receipt = await runTransfer({ pkg, manifest, target: spy, ...fast });
    expect(receipt.status).toBe('uploaded');
    const resumed = calls.slice(before);
    expect(resumed.some(([p]) => p === 'video/flight.demo.bin')).toBe(false); // la vidéo, déjà reçue, n'est pas renvoyée
  });

  it('pause : le signal annulé interrompt proprement, puis on peut reprendre', async () => {
    const { pkg, manifest } = await prep();
    const target = createDemoUploadTarget(); const ctl = new AbortController();
    await expect(runTransfer({ pkg, manifest, target, ...fast, signal: ctl.signal, onProgress: (p) => { if (p.sentBytes > 500_000) ctl.abort(); } })).rejects.toMatchObject({ code: 'aborted' });
    expect((await runTransfer({ pkg, manifest, target, ...fast })).status).toBe('uploaded');
  });

  it('la même mission ne peut pas être reçue deux fois', async () => {
    const { pkg, manifest } = await prep();
    const target = createDemoUploadTarget();
    await runTransfer({ pkg, manifest, target, ...fast });
    await expect(runTransfer({ pkg, manifest, target, ...fast })).rejects.toMatchObject({ code: 'conflict' });
  });

  it('octets corrompus en route : le serveur le détecte et refuse (reçue ≠ « transférée »)', async () => {
    const { pkg, manifest } = await prep();
    const target = createDemoUploadTarget();
    const evil: UploadTarget = { ...target, putChunk: (s, p, o, b) => { const c = b.slice(); if (p.endsWith('.jsonl') && o === 0) c[3] = c[3]! ^ 1; return target.putChunk(s, p, o, c); } };
    const receipt = await runTransfer({ pkg, manifest, target: evil, ...fast });
    expect(receipt.status).toBe('failed');
    expect(receipt.errors).toEqual([{ code: 'server_hash_mismatch', params: { path: 'telemetry/track.jsonl' } }]);
  });

  it('les fichiers d\'origine ne sont jamais modifiés par le transfert', async () => {
    const { pkg, manifest } = await prep();
    const before = new Map<string, string>();
    for (const [k, f] of pkg.files) before.set(k, await f.text());
    await runTransfer({ pkg, manifest, target: createDemoUploadTarget(), ...fast });
    expect(pkg.files.size).toBe(before.size);
    for (const [k, f] of pkg.files) expect(await f.text()).toBe(before.get(k));
  });

  it('TransferError expose son code', () => {
    expect(new TransferError('network').code).toBe('network');
  });
});
