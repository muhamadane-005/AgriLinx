import { IRRIGATION as C, IrrigationController, type IrrigationEvent } from './irrigation';
import { fakeGps, formatGps, metres, sideOf, turnFor } from './guidance';

const run = (c: IrrigationController, seconds: number, dt = 0.1) => {
  const ev: IrrigationEvent[] = [];
  for (let t = 0; t < seconds; t += dt) ev.push(...c.step(dt));
  return ev;
};
const kinds = (ev: IrrigationEvent[]) => ev.map((e) => e.kind);

describe('régulation d\'arrosage simulée', () => {
  it('démarre sous 30 %, coupe à 70 % et ne redémarre pas tant que le sol reste humide', () => {
    const c = new IrrigationController(35);
    const ev = run(c, 60);
    expect(kinds(ev).slice(0, 2)).toEqual(['pump_on', 'pump_off_high']);
    const on = ev.find((e) => e.kind === 'pump_on')!;
    expect(on.kind === 'pump_on' && on.reading).toBeLessThanOrEqual(C.LOW); // arrondi affiché : 29,6 % s'affiche 30 %
    expect(c.snapshot().litres).toBeGreaterThan(0);
  });

  it('l\'arrêt manuel bloque l\'arrosage et coupe la pompe en marche', () => {
    const c = new IrrigationController(28);
    run(c, 1);
    expect(c.snapshot().pump).toBe(true);
    expect(c.toggleManual()).toEqual([{ kind: 'manual_on' }]);
    expect(kinds(c.step(0.1))).toContain('pump_off_manual');
    run(c, 30);
    expect(c.snapshot().pump).toBe(false); // sol sec mais mode manuel
    expect(c.snapshot().moisture).toBeLessThan(C.LOW);
    c.toggleManual();
    run(c, 1);
    expect(c.snapshot().pump).toBe(true); // retour en automatique
  });

  it('capteur bloqué bas : la sécurité de durée maximale coupe l\'eau et verrouille, la réparation réarme', () => {
    const c = new IrrigationController(55);
    c.toggleFault();
    const ev = run(c, 40);
    expect(kinds(ev)).toContain('sensor_alert');
    expect(kinds(ev)).toContain('pump_on');
    expect(kinds(ev)).toContain('pump_off_safety');
    expect(c.snapshot()).toMatchObject({ pump: false, locked: true, fault: true, reading: C.FAULT_READING });
    expect(c.snapshot().moisture).toBeGreaterThan(c.snapshot().reading); // le sol est en réalité bien plus humide que la lecture
    expect(run(c, 20).filter((e) => e.kind === 'pump_on')).toHaveLength(0); // verrouillé : pas de redémarrage
    expect(c.toggleFault()).toEqual([{ kind: 'sensor_repaired' }]);
    expect(c.snapshot()).toMatchObject({ locked: false, fault: false, sensorAlert: false });
  });

  it('l\'humidité reste bornée', () => {
    const c = new IrrigationController(10);
    c.toggleManual();
    run(c, 100);
    expect(c.snapshot().moisture).toBe(C.MIN);
  });
});

describe('guidage simulé', () => {
  it('traduit un changement de direction en consigne', () => {
    const h = { x: 0, y: -1 };
    expect(turnFor(h, { x: 0, y: -1 })).toBe('straight');
    expect(turnFor(h, { x: 0, y: 1 })).toBe('uturn');
    expect(turnFor(h, { x: -1, y: 0 })).toBe('left');
    expect(turnFor(h, { x: 1, y: 0 })).toBe('right');
  });
  it('convertit en mètres (au moins 1) et situe la plante', () => {
    expect(metres(0.1)).toBe(1);
    expect(metres(7)).toBe(14);
    expect(sideOf(3, 5)).toBe('left');
    expect(sideOf(8, 5)).toBe('right');
  });
  it('les coordonnées GPS sont fictives mais déterministes', () => {
    expect(formatGps(fakeGps(0, 0))).toBe('14.10600° N · 15.55200° O');
    expect(fakeGps(10, 10).lat).toBeLessThan(fakeGps(0, 0).lat);
  });
});
