import { Sha256 } from './sha256';

/** Fichier lisible par morceaux : un `File`/`Blob` du navigateur convient, ainsi qu'un fichier en mémoire (tests, démonstration). */
export interface FileLike {
  readonly name: string;
  readonly size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
  text(): Promise<string>;
}

export const CHUNK_BYTES = 1024 * 1024;

export async function readRange(f: FileLike, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await f.slice(start, Math.min(end, f.size)).arrayBuffer());
}

/** Empreinte SHA-256 d'un fichier, lue par morceaux ; `onProgress(octets lus)` pour la barre de progression. */
export async function hashFile(f: FileLike, onProgress?: (done: number) => void, signal?: AbortSignal): Promise<string> {
  const h = new Sha256();
  for (let off = 0; off < f.size; off += CHUNK_BYTES) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    h.update(await readRange(f, off, off + CHUNK_BYTES));
    onProgress?.(Math.min(f.size, off + CHUNK_BYTES));
  }
  return h.digestHex();
}

/** Fichier en mémoire. */
export function memFile(name: string, data: Uint8Array | string): FileLike {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return {
    name, size: bytes.length,
    slice: (s, e) => ({ arrayBuffer: async () => bytes.slice(s, e).buffer as ArrayBuffer }),
    text: async () => new TextDecoder().decode(bytes),
  };
}
