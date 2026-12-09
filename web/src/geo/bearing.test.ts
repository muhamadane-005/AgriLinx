import { bearingDegrees, compassKey, readGuidance } from './bearing';

const o = { lng: -15.55, lat: 14.1 };
// 0,001° ≈ 110 m en latitude ; ≈ 107 m en longitude à 14° de latitude.
describe('guidage : cap et distance', () => {
  it('donne les quatre points cardinaux', () => {
    expect(bearingDegrees(o, { lng: o.lng, lat: o.lat + 0.001 })).toBeCloseTo(0, 0);
    expect(bearingDegrees(o, { lng: o.lng + 0.001, lat: o.lat })).toBeCloseTo(90, 0);
    expect(bearingDegrees(o, { lng: o.lng, lat: o.lat - 0.001 })).toBeCloseTo(180, 0);
    expect(bearingDegrees(o, { lng: o.lng - 0.001, lat: o.lat })).toBeCloseTo(270, 0);
  });
  it('arrondit à huit directions, sans dépasser 360°', () => {
    expect(compassKey(0)).toBe('n');
    expect(compassKey(359)).toBe('n');
    expect(compassKey(44)).toBe('ne');
    expect(compassKey(181)).toBe('s');
    expect(compassKey(300)).toBe('nw');
    expect(compassKey(-10)).toBe('n');
  });
  it('calcule une distance plausible et reste « dans la zone » à l\'intérieur de l\'incertitude cumulée', () => {
    const t = { lng: o.lng, lat: o.lat + 0.001 }; // ≈ 111 m au nord
    const far = readGuidance(o, t, 4, 5);
    expect(far.distanceMeters).toBeGreaterThan(105);
    expect(far.distanceMeters).toBeLessThan(115);
    expect(far.compass).toBe('n');
    expect(far.inZone).toBe(false);
    const near = readGuidance({ lng: o.lng, lat: o.lat + 0.00095 }, t, 4, 5); // ≈ 5,5 m
    expect(near.inZone).toBe(true);
  });
});
