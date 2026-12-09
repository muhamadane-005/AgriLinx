import { CATALOGS } from '../i18n/translate';
import {
  activeFilterCount, buildAlerts, canFarmerSetStatus, CAUSE_COUNT, cropsOf, DEFAULT_OBS_FILTERS, filterObservations, guidanceMode, latestMission, markerTone,
  missionDurationMinutes, missionGroup, positionQuality, sameZone, summarizeParcel, SYMPTOMS, uncertaintyRadius, type ObsFilters,
} from './observations';
import type { Mission, Observation } from './types';

const base = { origin: 'demo' as const, createdAt: '2026-06-01T08:00:00.000Z', updatedAt: '2026-06-01T08:00:00.000Z' };
const obs = (id: string, over: Partial<Observation> = {}): Observation => ({
  ...base, id, clientId: 'c', missionId: 'm1', parcelId: 'p1', imagePath: 'x', sourceVideoPath: 'v', videoTimeSeconds: 1,
  symptom: 'yellowing', confidence: 0.6, positionSource: 'plant_estimate', modelVersion: 'demo-simulated-0', simulated: true, status: 'new',
  position: { lng: -15.55, lat: 14.1 }, positionUncertaintyMeters: 3, ...over,
});
const mission = (id: string, status: Mission['status'], startedAt: string, over: Partial<Mission> = {}): Mission => ({
  ...base, id, clientId: 'c', droneId: 'd', parcelIds: ['p1'], startedAt, status, storagePaths: [], ...over,
});
const metersNorth = (m: number) => 14.1 + m / 110700;

describe('droits de l\'agriculteur sur le statut', () => {
  it('peut suivre, résoudre, signaler une erreur ; ne peut pas « vérifier » (validation agronomique)', () => {
    expect(canFarmerSetStatus('monitoring')).toBe(true);
    expect(canFarmerSetStatus('resolved')).toBe(true);
    expect(canFarmerSetStatus('unconfirmed')).toBe(true);
    expect(canFarmerSetStatus('verified')).toBe(false);
    expect(canFarmerSetStatus('new')).toBe(false);
  });
});

describe('textes des symptômes', () => {
  it('chaque symptôme a un nom, une explication et ses causes en français ET en anglais', () => {
    for (const lang of ['fr', 'en'] as const) {
      for (const code of SYMPTOMS) {
        expect(CATALOGS[lang][`symptom.${code}.name`], `${lang} ${code} name`).toBeTruthy();
        expect(CATALOGS[lang][`symptom.${code}.explanation`], `${lang} ${code} explanation`).toBeTruthy();
        for (let i = 1; i <= CAUSE_COUNT[code]; i++) expect(CATALOGS[lang][`symptom.${code}.cause${i}`], `${lang} ${code} cause${i}`).toBeTruthy();
      }
    }
  });
  it('ne contient jamais d\'affirmation de maladie ni de recommandation de produit', () => {
    const forbidden = /vous devez (traiter|appliquer)|appliquez|pulvéris|fongicide|insecticide|herbicide.*(utilis|appliqu)|you must (treat|apply)|spray|apply (a )?(fungicide|pesticide)/i;
    for (const lang of ['fr', 'en'] as const) {
      for (const [k, v] of Object.entries(CATALOGS[lang])) if (k.startsWith('symptom.')) expect(v, `${lang} ${k}`).not.toMatch(forbidden);
    }
  });
});

describe('observations d\'une même zone', () => {
  it('rapproche par distance, même parcelle, du plus récent au plus ancien', () => {
    const target = obs('t', { createdAt: '2026-06-10T00:00:00.000Z' });
    const near1 = obs('a', { createdAt: '2026-05-01T00:00:00.000Z', position: { lng: -15.55, lat: metersNorth(10) } });
    const near2 = obs('b', { createdAt: '2026-05-20T00:00:00.000Z', position: { lng: -15.55, lat: metersNorth(5) } });
    const far = obs('c', { position: { lng: -15.55, lat: metersNorth(200) } });
    const otherParcel = obs('d', { parcelId: 'p2' });
    expect(sameZone(target, [target, near1, near2, far, otherParcel]).map((o) => o.id)).toEqual(['b', 'a']);
  });
  it('une position approximative élargit la zone ; une position absente exclut', () => {
    const t = obs('t', { positionUncertaintyMeters: 3 });
    const wide = obs('w', { position: { lng: -15.55, lat: metersNorth(40) }, positionUncertaintyMeters: 20 });
    expect(sameZone(t, [wide]).map((o) => o.id)).toEqual(['w']); // 40 ≤ 25 + 3 + 20
    expect(sameZone(t, [obs('n', { position: undefined })])).toEqual([]);
    expect(sameZone(obs('x', { position: undefined }), [wide])).toEqual([]);
  });
});

describe('qualité de position', () => {
  it('position de plante estimée avec incertitude vs position du drone seule', () => {
    expect(positionQuality(obs('a'))).toBe('plant_estimate');
    expect(positionQuality(obs('b', { positionSource: 'drone_position' }))).toBe('drone_only');
    expect(positionQuality(obs('c', { positionUncertaintyMeters: undefined }))).toBe('drone_only'); // estimée mais sans incertitude : jamais « exacte »
    expect(positionQuality(obs('d', { position: undefined }))).toBe('unknown');
  });
  it('rayon d\'incertitude dessiné : connu, sinon rayon prudent', () => {
    expect(uncertaintyRadius(obs('a'))).toBe(3);
    expect(uncertaintyRadius(obs('b', { positionSource: 'drone_position', positionUncertaintyMeters: undefined }))).toBe(30);
  });
});

describe('alertes', () => {
  const now = new Date('2026-06-10T12:00:00.000Z');
  it('signale erreur, mission non traitée depuis plus de 24 h, vérification requise, nouvelles observations', () => {
    const alerts = buildAlerts([
      mission('m1', 'failed', '2026-06-09T10:00:00.000Z', { errorMessage: 'x' }),
      mission('m2', 'processing', '2026-06-08T10:00:00.000Z'),
      mission('m3', 'processing', '2026-06-10T11:00:00.000Z'), // récente : pas « bloquée »
      mission('m4', 'review_required', '2026-06-10T09:00:00.000Z'),
      mission('m5', 'completed', '2026-06-01T09:00:00.000Z'),
    ], [obs('a', { confidence: 0.9 }), obs('b', { confidence: 0.4 }), obs('c', { status: 'resolved', confidence: 0.95 })], now);
    expect(alerts.map((a) => [a.kind, a.count])).toEqual([
      ['mission_failed', 1], ['mission_stuck', 1], ['mission_review', 1], ['important_observation', 1], ['new_observations', 2],
    ]);
    expect(alerts[0].severity).toBe('critical');
  });
  it('aucune alerte quand tout va bien', () => {
    expect(buildAlerts([mission('m', 'completed', '2026-06-01T00:00:00.000Z')], [obs('a', { status: 'resolved' })], now)).toEqual([]);
  });
});

describe('missions', () => {
  it('dernière mission et durée', () => {
    const a = mission('a', 'completed', '2026-06-01T08:00:00.000Z', { endedAt: '2026-06-01T08:25:00.000Z' });
    const b = mission('b', 'completed', '2026-06-05T08:00:00.000Z');
    expect(latestMission([a, b])!.id).toBe('b');
    expect(missionDurationMinutes(a)).toBe(25);
    expect(missionDurationMinutes(b)).toBeNull();
    expect(latestMission([])).toBeUndefined();
  });
});

describe('filtres, synthèses et guidage', () => {
  const mkObs = (id: string, parcelId: string, symptom: Observation['symptom'], status: Observation['status'], createdAt: string, extra: Partial<Observation> = {}): Observation => ({
    id, clientId: 'c', missionId: 'm', parcelId, imagePath: 'p', sourceVideoPath: 'v', videoTimeSeconds: 0, symptom, confidence: 0.5,
    positionSource: 'plant_estimate', modelVersion: 'x', simulated: true, status, origin: 'production', createdAt, updatedAt: createdAt, ...extra,
  });
  const parcels = [{ id: 'A', crop: 'Tomates', areaSquareMeters: 1000 }, { id: 'B', crop: 'Oignons', areaSquareMeters: 500 }, { id: 'C', crop: 'Tomates', areaSquareMeters: 200 }];
  const list = [
    mkObs('1', 'A', 'yellowing', 'new', '2026-03-10T10:00:00Z'),
    mkObs('2', 'A', 'leaf_spots', 'resolved', '2026-03-01T10:00:00Z'),
    mkObs('3', 'B', 'wilting', 'verified', '2026-03-05T10:00:00Z'),
    mkObs('4', 'C', 'yellowing', 'monitoring', '2026-03-07T10:00:00Z'),
  ];
  const ids = (f: Partial<ObsFilters>) => filterObservations(list, { ...DEFAULT_OBS_FILTERS, status: 'all', ...f }, parcels).map((o) => o.id);

  it('trie du plus récent au plus ancien et filtre par statut', () => {
    expect(ids({})).toEqual(['1', '4', '3', '2']);
    expect(ids({ status: 'open' })).toEqual(['1', '4']);
    expect(ids({ status: 'examine' })).toEqual(['1']);
    expect(ids({ status: 'verified' })).toEqual(['3']);
  });
  it('filtre par parcelle, culture, catégorie et dates (bornes incluses)', () => {
    expect(ids({ parcelId: 'A' })).toEqual(['1', '2']);
    expect(ids({ crop: 'Tomates' })).toEqual(['1', '4', '2']);
    expect(ids({ symptom: 'yellowing' })).toEqual(['1', '4']);
    expect(ids({ from: '2026-03-05', to: '2026-03-07' })).toEqual(['4', '3']);
    expect(ids({ crop: 'Oignons', symptom: 'yellowing' })).toEqual([]);
  });
  it('compte les filtres actifs sans compter le statut', () => {
    expect(activeFilterCount(DEFAULT_OBS_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_OBS_FILTERS, status: 'all', crop: 'Tomates', from: '2026-01-01' })).toBe(2);
  });
  it('résume une parcelle et son statut de suivi', () => {
    expect(summarizeParcel('A', list)).toMatchObject({ total: 2, open: 1, treated: 1, tracking: 'attention', last: { id: '1' } });
    expect(summarizeParcel('C', list).tracking).toBe('monitoring');
    expect(summarizeParcel('B', list).tracking).toBe('clear');
    expect(summarizeParcel('Z', list)).toMatchObject({ total: 0, tracking: 'clear', last: undefined });
  });
  it('regroupe les cultures par surface décroissante', () => {
    expect(cropsOf(parcels)).toEqual([{ crop: 'Tomates', parcels: 2, areaSquareMeters: 1200 }, { crop: 'Oignons', parcels: 1, areaSquareMeters: 500 }]);
  });
  it('teinte les marqueurs selon le statut', () => {
    expect(markerTone(list[0])).toBe('alert');
    expect(markerTone(list[3])).toBe('ok');
    expect(markerTone(list[1])).toBe('done');
  });
  it('le guidage réel exige une position non fictive', () => {
    expect(guidanceMode(mkObs('x', 'A', 'other', 'new', '2026-03-01T00:00:00Z'))).toBe('unavailable');
    expect(guidanceMode(mkObs('x', 'A', 'other', 'new', '2026-03-01T00:00:00Z', { position: { lng: 1, lat: 1 } }))).toBe('real');
    expect(guidanceMode(mkObs('x', 'A', 'other', 'new', '2026-03-01T00:00:00Z', { position: { lng: 1, lat: 1 }, origin: 'demo' }))).toBe('demo');
  });
});

describe('groupes de missions', () => {
  it('regroupe les états sans en inventer', () => {
    expect(['recorded', 'transferring', 'uploaded', 'validating', 'processing'].map((s) => missionGroup({ status: s as Mission['status'] }))).toEqual(Array(5).fill('pending'));
    expect(missionGroup({ status: 'review_required' })).toBe('review');
    expect(missionGroup({ status: 'completed' })).toBe('done');
    expect(missionGroup({ status: 'failed' })).toBe('failed');
  });
});
