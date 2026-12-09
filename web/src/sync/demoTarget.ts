import type { Issue, ManifestV1 } from './manifest';
import { Sha256 } from './sha256';
import { TransferError, type Receipt, type UploadTarget } from './transfer';

/**
 * « Serveur » de DÉMONSTRATION : garde les octets en mémoire et revérifie réellement taille et SHA-256, mais rien n'est
 * envoyé nulle part et tout disparaît au rechargement de la page. Sert à montrer le parcours ; ne prouve rien sur le
 * réseau ni sur la réception réelle.
 */
export interface DemoUploadTarget extends UploadTarget {
  /** Provoque `n` échecs réseau consécutifs sur les prochains morceaux (démonstration de la reprise). */
  injectNetworkFailures(n: number): void;
  receipts(): Receipt[];
}

interface Session { manifest: ManifestV1; files: Map<string, { parts: Uint8Array[]; received: number }> }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** `chunkDelayMs` : délai artificiel par morceau pour que la progression, la pause et la coupure soient visibles en démonstration. */
export function createDemoUploadTarget(opts: { chunkDelayMs?: number } = {}): DemoUploadTarget {
  const chunkDelayMs = opts.chunkDelayMs ?? 0;
  const sessions = new Map<string, Session>();
  const done = new Map<string, Receipt>();
  let failures = 0;
  return {
    simulated: true,
    injectNetworkFailures: (n) => { failures = n; },
    receipts: () => [...done.values()],
    async begin(manifest) {
      if (done.get(manifest.missionId)?.status === 'uploaded') throw new TransferError('conflict', 'already_received');
      let s = sessions.get(manifest.missionId);
      if (!s) { s = { manifest, files: new Map(manifest.files.map((f) => [f.path, { parts: [], received: 0 }])) }; sessions.set(manifest.missionId, s); }
      return { sessionId: manifest.missionId, received: Object.fromEntries([...s.files].map(([p, f]) => [p, f.received])) };
    },
    async putChunk(sessionId, path, offset, bytes) {
      if (chunkDelayMs) await sleep(chunkDelayMs);
      if (failures > 0) { failures--; throw new TransferError('network', 'injected'); }
      const f = sessions.get(sessionId)?.files.get(path);
      if (!f) throw new TransferError('rejected', 'unknown_file');
      if (offset !== f.received) throw new TransferError('rejected', 'offset');
      f.parts.push(bytes.slice()); f.received += bytes.length;
    },
    async complete(sessionId) {
      const s = sessions.get(sessionId);
      if (!s) throw new TransferError('rejected', 'no_session');
      const errors: Issue[] = []; let ok = 0;
      for (const mf of s.manifest.files) {
        const f = s.files.get(mf.path)!;
        if (f.received !== mf.sizeBytes) { errors.push({ code: 'server_incomplete', params: { path: mf.path } }); continue; }
        const h = new Sha256(); f.parts.forEach((p) => h.update(p));
        if (h.digestHex() !== mf.sha256) errors.push({ code: 'server_hash_mismatch', params: { path: mf.path } }); else ok++;
      }
      const receipt: Receipt = { missionId: s.manifest.missionId, status: errors.length ? 'failed' : 'uploaded', receivedAt: new Date().toISOString(), verifiedFiles: ok, errors, simulated: true };
      done.set(s.manifest.missionId, receipt);
      if (errors.length) sessions.delete(sessionId); // un échec de validation impose un nouvel envoi complet
      return receipt;
    },
  };
}
