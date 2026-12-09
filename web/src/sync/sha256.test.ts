/// <reference types="node" />
import { createHash, randomBytes } from 'node:crypto';
import { hashFile, memFile } from './files';
import { Sha256, sha256Bytes } from './sha256';

const ref = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

describe('SHA-256 incrémental', () => {
  it('vecteurs officiels', () => {
    expect(sha256Bytes(new Uint8Array())).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Bytes(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Bytes(new TextEncoder().encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  });
  it('identique à node:crypto pour toutes les tailles autour des frontières de bloc, quel que soit le découpage', () => {
    for (const n of [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 70001]) {
      const data = new Uint8Array(randomBytes(n));
      const h = new Sha256();
      for (let i = 0; i < n; i += 37) h.update(data.subarray(i, i + 37));
      expect(h.digestHex()).toBe(ref(data));
    }
  });
  it('hashFile lit par morceaux et rapporte la progression', async () => {
    const data = new Uint8Array(randomBytes(2.5 * 1024 * 1024));
    const seen: number[] = [];
    expect(await hashFile(memFile('x.bin', data), (d) => seen.push(d))).toBe(ref(data));
    expect(seen).toEqual([1048576, 2097152, 2621440]);
  });
  it('hashFile peut être interrompu', async () => {
    const ctl = new AbortController(); ctl.abort();
    await expect(hashFile(memFile('x', new Uint8Array(10)), undefined, ctl.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});
