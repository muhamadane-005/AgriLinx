// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalizeDroneConfig } from './droneConfig';

describe('configuration du drone — copie serveur', () => {
  it('applique les mêmes règles que le frontend', () => {
    expect(normalizeDroneConfig({ camera: '  Cam 4K ', gpsModule: '', clock: 'rtc', configStatus: 'to_test', notes: '' }))
      .toEqual({ camera: 'Cam 4K', clock: 'rtc', configStatus: 'to_test' });
    expect(() => normalizeDroneConfig({ clock: 'atomic' })).toThrow(/heure/);
    expect(() => normalizeDroneConfig({ configStatus: 'ready' })).toThrow(/configuration/);
    expect(() => normalizeDroneConfig({ camera: 'x'.repeat(121) })).toThrow(/120/);
    expect(() => normalizeDroneConfig({ notes: 'x'.repeat(501) })).toThrow(/500/);
  });
  it('la logique de validation reste identique à web/src/domain/droneConfig.ts (hors en-têtes de types)', () => {
    const body = (s: string) => s.slice(s.indexOf('const MAX_TEXT'));
    const web = readFileSync(resolve(__dirname, '../../../web/src/domain/droneConfig.ts'), 'utf8');
    const fn = readFileSync(resolve(__dirname, 'droneConfig.ts'), 'utf8');
    expect(body(fn)).toBe(body(web));
  });
});
