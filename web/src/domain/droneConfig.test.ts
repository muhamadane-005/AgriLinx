import { normalizeDroneConfig } from './droneConfig';

describe('configuration du drone — validation', () => {
  it('nettoie les textes et supprime les champs vides', () => {
    expect(normalizeDroneConfig({ camera: '  Cam 4K ', gpsModule: '', clock: 'rtc', configStatus: 'to_test', notes: '' }))
      .toEqual({ camera: 'Cam 4K', clock: 'rtc', configStatus: 'to_test' });
  });
  it('refuse une source d\'heure ou un état inconnus', () => {
    expect(() => normalizeDroneConfig({ clock: 'atomic' })).toThrow(/heure/);
    expect(() => normalizeDroneConfig({ configStatus: 'ready' })).toThrow(/configuration/);
  });
  it('refuse les textes trop longs et les types invalides', () => {
    expect(() => normalizeDroneConfig({ camera: 'x'.repeat(121) })).toThrow(/120/);
    expect(() => normalizeDroneConfig({ notes: 'x'.repeat(501) })).toThrow(/500/);
    expect(() => normalizeDroneConfig({ camera: 12 })).toThrow(/texte/);
    expect(() => normalizeDroneConfig(null)).toThrow(/invalide/);
  });
});
