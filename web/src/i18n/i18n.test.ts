import { CATALOGS, translate } from './translate';
import { LOCALES } from './types';

describe('catalogues de traduction', () => {
  it('le catalogue anglais couvre exactement les clés du français', () => {
    expect(Object.keys(CATALOGS.en).sort()).toEqual(Object.keys(CATALOGS.fr).sort());
  });

  it('les paramètres {x} sont identiques en français et en anglais', () => {
    const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(CATALOGS.fr)) {
      expect(params(CATALOGS.en[key]), key).toEqual(params(CATALOGS.fr[key]));
    }
  });

  it('les langues non validées ne contiennent aucune traduction non relue', () => {
    for (const l of LOCALES.filter((x) => x.status === 'pending_validation')) {
      expect(Object.keys(CATALOGS[l.code]), l.code).toEqual([]);
    }
  });

  it('retombe sur le français pour une langue non validée', () => {
    expect(translate('wo', 'auth.submit')).toBe(CATALOGS.fr['auth.submit']);
    expect(translate('ser', 'auth.submit')).toBe(CATALOGS.fr['auth.submit']);
    expect(translate('ff', 'auth.submit')).toBe(CATALOGS.fr['auth.submit']);
  });

  it('utilise l\'anglais complet et interpole les paramètres', () => {
    expect(translate('en', 'farmer.greeting', { name: 'Awa' })).toBe('Hello Awa!');
  });

  it('renvoie la clé brute si elle est inconnue (détectable)', () => {
    expect(translate('fr', 'cle.inconnue')).toBe('cle.inconnue');
  });
});
