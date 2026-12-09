import { readRange } from './files';
import type { Issue, ManifestV1 } from './manifest';
import { resolveFile, type MissionPackage } from './package';

export type TransferErrorCode = 'network' | 'conflict' | 'rejected' | 'aborted';
export class TransferError extends Error {
  constructor(public code: TransferErrorCode, message?: string) { super(message ?? code); }
}

export interface Receipt {
  missionId: string;
  /** `uploaded` seulement si le serveur a revérifié taille et SHA-256 de chaque fichier. */
  status: 'uploaded' | 'failed';
  receivedAt: string;
  verifiedFiles: number;
  errors: Issue[];
  /** Vrai quand le « serveur » est la démonstration en mémoire : rien n'a été envoyé nulle part. */
  simulated: boolean;
}

/**
 * Contrat de la réception serveur. Le transfert est reprenable : `begin` indique, pour chaque fichier, combien d'octets
 * contigus sont déjà reçus ; `putChunk` n'accepte que l'octet suivant ; `complete` déclenche la revérification serveur.
 * Une implémentation de production (Cloud Storage + fonction de validation) reste à raccorder.
 */
export interface UploadTarget {
  readonly simulated: boolean;
  begin(manifest: ManifestV1): Promise<{ sessionId: string; received: Record<string, number> }>;
  putChunk(sessionId: string, path: string, offset: number, bytes: Uint8Array): Promise<void>;
  complete(sessionId: string): Promise<Receipt>;
}

export interface TransferProgress { sentBytes: number; totalBytes: number; path?: string }
export interface TransferOptions {
  pkg: MissionPackage; manifest: ManifestV1; target: UploadTarget;
  signal?: AbortSignal; chunkBytes?: number; retries?: number; retryDelayMs?: number;
  onProgress?: (p: TransferProgress) => void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Envoie les fichiers d'une mission déjà vérifiée. Ne modifie ni ne supprime JAMAIS les fichiers d'origine.
 * Reprise : relancer `runTransfer` repart des octets déjà reçus. Une coupure réseau est retentée quelques fois
 * avant d'être signalée ; une pause (signal annulé) lève `aborted`.
 */
export async function runTransfer(o: TransferOptions): Promise<Receipt> {
  const { pkg, manifest, target, signal, onProgress } = o;
  const chunk = o.chunkBytes ?? 256 * 1024, retries = o.retries ?? 2, delay = o.retryDelayMs ?? 400;
  const totalBytes = manifest.files.reduce((a, f) => a + f.sizeBytes, 0);
  const { sessionId, received } = await target.begin(manifest);
  let sent = manifest.files.reduce((a, f) => a + Math.min(received[f.path] ?? 0, f.sizeBytes), 0);
  onProgress?.({ sentBytes: sent, totalBytes });

  for (const f of manifest.files) {
    const file = resolveFile(pkg, f.path);
    if (!file) throw new TransferError('rejected', `missing:${f.path}`);
    for (let off = Math.min(received[f.path] ?? 0, f.sizeBytes); off < f.sizeBytes; ) {
      if (signal?.aborted) throw new TransferError('aborted');
      const bytes = await readRange(file, off, off + chunk);
      for (let attempt = 0; ; attempt++) {
        try { await target.putChunk(sessionId, f.path, off, bytes); break; } catch (e) {
          if (signal?.aborted) throw new TransferError('aborted');
          if (e instanceof TransferError && e.code === 'network' && attempt < retries) { await sleep(delay * (attempt + 1)); continue; }
          throw e;
        }
      }
      off += bytes.length; sent += bytes.length;
      onProgress?.({ sentBytes: sent, totalBytes, path: f.path });
    }
  }
  if (signal?.aborted) throw new TransferError('aborted');
  return target.complete(sessionId);
}
