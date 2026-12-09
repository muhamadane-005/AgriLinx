import { areaSquareMeters, distanceMeters, perimeterMeters } from './area';
import { ImportError, parseGeoFile, parseGeoJSON, parseKML, toGeoJSONPolygon } from './importers';
import {
  addPoint, closeSurvey, initialSurvey, movePoint, pauseSurvey, qualityOf, removePoint, resumeSurvey,
  startSurvey, summarize, undoLast, type SurveyPoint,
} from './survey';
import { closeRing, openRing, type GeoPoint, type Ring } from './types';
import { validateRing } from './validate';

/** Rectangle de w×h mètres autour d'un point (ordre de grandeur local, via mètres par degré WGS84). */
function rect(lat: number, lng: number, w: number, h: number): Ring {
  const p = (lat * Math.PI) / 180;
  const mLat = 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p);
  const mLng = 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p);
  const dx = w / 2 / mLng, dy = h / 2 / mLat;
  return [
    { lng: lng - dx, lat: lat - dy }, { lng: lng + dx, lat: lat - dy },
    { lng: lng + dx, lat: lat + dy }, { lng: lng - dx, lat: lat + dy },
  ];
}
const KAFFRINE = { lat: 14.1, lng: -15.55 };
const near = (a: number, b: number, rel: number) => expect(Math.abs(a - b) / b).toBeLessThan(rel);

describe('superficie géodésique', () => {
  it('100 m × 100 m ≈ 10 000 m² (± 0,2 %) à Kaffrine', () => {
    near(areaSquareMeters(rect(KAFFRINE.lat, KAFFRINE.lng, 100, 100)), 10000, 0.002);
  });
  it('indépendante de l\'orientation et du sens du contour', () => {
    const r = rect(KAFFRINE.lat, KAFFRINE.lng, 200, 50);
    near(areaSquareMeters([...r].reverse()), areaSquareMeters(r), 1e-9);
    near(areaSquareMeters(r), 10000, 0.002);
  });
  it('1° × 1° à l\'équateur ≈ 12 309 km²', () => {
    const cell: Ring = [{ lng: 0, lat: 0 }, { lng: 1, lat: 0 }, { lng: 1, lat: 1 }, { lng: 0, lat: 1 }];
    near(areaSquareMeters(cell), 12.309e9, 0.002);
  });
  it('1 ha ≈ 10 000 m² aussi à haute latitude (Louga → 60° N)', () => {
    near(areaSquareMeters(rect(60, 10, 100, 100)), 10000, 0.003);
  });
  it('distance et périmètre cohérents', () => {
    near(perimeterMeters(rect(KAFFRINE.lat, KAFFRINE.lng, 100, 100)), 400, 0.005);
    near(distanceMeters({ lng: 0, lat: 0 }, { lng: 0, lat: 1 }), 111195, 0.003);
  });
  it('moins de 3 points : aire nulle', () => {
    expect(areaSquareMeters([{ lng: 0, lat: 0 }, { lng: 1, lat: 1 }])).toBe(0);
  });
});

describe('validation des polygones', () => {
  it('accepte un rectangle, fermé ou non', () => {
    const r = rect(KAFFRINE.lat, KAFFRINE.lng, 100, 100);
    expect(validateRing(r).ok).toBe(true);
    expect(validateRing(closeRing(r)).ok).toBe(true);
  });
  it('refuse moins de 3 points', () => {
    expect(validateRing(rect(14, -15, 100, 100).slice(0, 2)).errors).toContain('too_few_points');
  });
  it('détecte un contour qui se croise (papillon)', () => {
    const [a, b, c, d] = rect(14, -15, 100, 100);
    expect(validateRing([a, c, b, d]).errors).toContain('self_intersection');
  });
  it('détecte les points confondus', () => {
    const [a, b, c] = rect(14, -15, 100, 100);
    expect(validateRing([a, b, { ...b }, c]).errors).toContain('duplicate_points');
  });
  it('refuse des coordonnées hors limites ou non numériques', () => {
    expect(validateRing([{ lng: 0, lat: 95 }, { lng: 1, lat: 0 }, { lng: 0, lat: 1 }]).errors).toContain('out_of_range');
    expect(validateRing([{ lng: NaN, lat: 1 }, { lng: 1, lat: 0 }, { lng: 0, lat: 1 }]).errors).toContain('out_of_range');
  });
  it('avertit (sans bloquer) pour une très petite ou très grande surface', () => {
    expect(validateRing(rect(14, -15, 3, 3)).warnings).toContain('very_small');
    expect(validateRing(rect(14, -15, 20000, 20000)).warnings).toContain('very_large');
  });
  it('refuse trois points alignés (aire nulle)', () => {
    const p = (lng: number) => ({ lng, lat: 14 });
    expect(validateRing([p(-15), p(-14.999), p(-14.998)]).errors).toContain('zero_area');
  });
});

describe('relevé GPS', () => {
  const at = '2026-06-01T08:00:00.000Z';
  const pt = (lng: number, lat: number, accuracy: number): SurveyPoint => ({ lng, lat, accuracy, at });
  const corners = rect(KAFFRINE.lat, KAFFRINE.lng, 100, 100);

  it('classe la précision : bonne, faible, refusée', () => {
    expect(qualityOf(4)).toBe('good');
    expect(qualityOf(15)).toBe('weak');
    expect(qualityOf(40)).toBe('refused');
    expect(qualityOf(NaN)).toBe('refused');
  });
  it('n\'enregistre rien tant que le relevé n\'est pas démarré, ni en pause', () => {
    expect(addPoint(initialSurvey(), pt(...([corners[0].lng, corners[0].lat] as [number, number]), 3), {}).ok).toBe(false);
    const paused = pauseSurvey(startSurvey(initialSurvey()));
    expect(addPoint(paused, pt(corners[0].lng, corners[0].lat, 3))).toMatchObject({ ok: false, reason: 'not_running' });
  });
  it('refuse un point de mauvaise précision et exige une confirmation pour un point faible', () => {
    const s = startSurvey(initialSurvey());
    expect(addPoint(s, pt(corners[0].lng, corners[0].lat, 40))).toMatchObject({ ok: false, reason: 'accuracy_too_low' });
    expect(addPoint(s, pt(corners[0].lng, corners[0].lat, 15))).toMatchObject({ ok: false, reason: 'needs_confirmation' });
    expect(addPoint(s, pt(corners[0].lng, corners[0].lat, 15), { confirmWeak: true }).ok).toBe(true);
  });
  it('refuse un point quasi identique au précédent', () => {
    let s = startSurvey(initialSurvey());
    const r = addPoint(s, pt(corners[0].lng, corners[0].lat, 3));
    if (r.ok) s = r.state;
    expect(addPoint(s, pt(corners[0].lng, corners[0].lat, 3))).toMatchObject({ ok: false, reason: 'too_close' });
  });
  it('relève un carré complet, annule/supprime/déplace un point, ferme et calcule', () => {
    let s = startSurvey(initialSurvey());
    for (const c of corners) {
      const r = addPoint(s, pt(c.lng, c.lat, 4));
      expect(r.ok).toBe(true);
      if (r.ok) s = r.state;
    }
    expect(s.points).toHaveLength(4);
    expect(undoLast(s).points).toHaveLength(3);
    expect(removePoint(s, 1).points).toHaveLength(3);
    expect(movePoint(s, 0, { lng: 0, lat: 0 }).points[0]).toMatchObject({ lng: 0, lat: 0, accuracy: 4 });
    s = closeSurvey(pauseSurvey(s));
    expect(s.status).toBe('closed');
    expect(undoLast(s).points).toHaveLength(4); // un relevé fermé n'est plus modifiable sans le rouvrir
    const sum = summarize(s);
    near(sum.areaSquareMeters, 10000, 0.002);
    expect(sum.meanAccuracyMeters).toBe(4);
    near(sum.areaUncertaintySquareMeters, 400 * 4, 0.01); // périmètre × précision moyenne
    expect(resumeSurvey(pauseSurvey(startSurvey(initialSurvey()))).status).toBe('running');
  });
  it('refuse de fermer avec moins de 3 points', () => {
    expect(closeSurvey(startSurvey(initialSurvey())).status).toBe('running');
  });
});

describe('importation', () => {
  const sq = rect(14, -15, 100, 100);
  const ring = [...sq, sq[0]].map((p) => [p.lng, p.lat]);

  it('GeoJSON : Polygon, Feature, FeatureCollection avec noms', () => {
    const fc = { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { name: 'Tomates' }, geometry: { type: 'Polygon', coordinates: [ring] } },
      { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [0, 0] } },
    ] };
    const r = parseGeoJSON(JSON.stringify(fc));
    expect(r.polygons).toHaveLength(1);
    expect(r.polygons[0]).toMatchObject({ name: 'Tomates' });
    expect(r.polygons[0].ring).toHaveLength(4); // anneau rouvert
    expect(r.warnings).toContain('non_polygon_skipped');
  });
  it('GeoJSON : MultiPolygon éclaté, trous et altitudes signalés', () => {
    const withAlt = ring.map(([x, y]) => [x, y, 12]);
    const g = { type: 'MultiPolygon', coordinates: [[withAlt, ring], [ring]] };
    const r = parseGeoJSON(JSON.stringify(g));
    expect(r.polygons).toHaveLength(2);
    expect(r.warnings).toEqual(expect.arrayContaining(['multipolygon_split', 'holes_ignored', 'altitude_dropped']));
  });
  it('GeoJSON invalide ou sans polygone', () => {
    expect(() => parseGeoJSON('{pas du json')).toThrow(ImportError);
    expect(() => parseGeoJSON('{"type":"Point","coordinates":[0,0]}')).toThrowError(expect.objectContaining({ code: 'no_polygon' }));
  });
  it('KML : Placemark polygonal avec nom', () => {
    const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>
      <Placemark><name>Oignons</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
      ${[...sq, sq[0]].map((p) => `${p.lng},${p.lat},0`).join(' ')}
      </coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
      <Placemark><name>Puits</name><Point><coordinates>-15,14,0</coordinates></Point></Placemark></Document></kml>`;
    const r = parseKML(kml);
    expect(r.polygons).toHaveLength(1);
    expect(r.polygons[0].name).toBe('Oignons');
    expect(r.polygons[0].ring).toHaveLength(4);
    expect(r.warnings).toContain('non_polygon_skipped');
  });
  it('KML mal formé', () => {
    expect(() => parseKML('<kml><Placemark>')).toThrowError(expect.objectContaining({ code: 'invalid_xml' }));
  });
  it('choisit l\'analyseur par extension ou contenu, refuse un format inconnu ou trop gros', () => {
    const g = JSON.stringify({ type: 'Polygon', coordinates: [ring] });
    expect(parseGeoFile('x.geojson', g).polygons).toHaveLength(1);
    expect(parseGeoFile('sans-extension', g).polygons).toHaveLength(1);
    expect(() => parseGeoFile('x.txt', 'bonjour')).toThrowError(expect.objectContaining({ code: 'unsupported_format' }));
    expect(() => parseGeoFile('x.json', g, 6 * 1024 * 1024)).toThrowError(expect.objectContaining({ code: 'too_large' }));
  });
  it('export GeoJSON : anneau fermé [lon, lat]', () => {
    const g = toGeoJSONPolygon(sq);
    expect(g.coordinates[0]).toHaveLength(5);
    expect(g.coordinates[0][0]).toEqual(g.coordinates[0][4]);
    expect(g.coordinates[0][0]).toEqual([sq[0].lng, sq[0].lat]);
    expect(openRing(closeRing(sq))).toEqual(sq as GeoPoint[]);
  });
});
