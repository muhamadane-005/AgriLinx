import type { SimEvent } from '../../sim/FieldSimulation';
import type { IrrigationEvent } from '../../sim/irrigation';
import { IRRIGATION } from '../../sim/irrigation';

export type Translate = (key: string, params?: Record<string, string | number>) => string;
export type Tone = 'info' | 'ok' | 'warn' | 'ai';

/** Signe affiché pour chaque culture : réutilise le catalogue de symptômes de l'application (observation, pas diagnostic). */
export const CROP_SIGN = { mil: 'symptom.yellowing.name', ara: 'symptom.leaf_spots.name' } as const;

const LIMITS = { low: IRRIGATION.LOW, high: IRRIGATION.HIGH };

export function describeIrrigation(e: IrrigationEvent, t: Translate): { text: string; tone: Tone } {
  switch (e.kind) {
    case 'pump_on': return { text: t('sim.log.pumpOn', { reading: e.reading, ...LIMITS }), tone: 'info' };
    case 'pump_off_high': return { text: t('sim.log.pumpOffHigh', { reading: e.reading, ...LIMITS }), tone: 'ok' };
    case 'pump_off_manual': return { text: t('sim.log.pumpOffManual'), tone: 'warn' };
    case 'pump_off_safety': return { text: t('sim.log.pumpOffSafety'), tone: 'warn' };
    case 'sensor_alert': return { text: t('sim.log.sensorAlert'), tone: 'warn' };
    case 'sensor_fault_start': return { text: t('sim.log.sensorFault'), tone: 'warn' };
    case 'sensor_repaired': return { text: t('sim.log.sensorRepaired'), tone: 'ok' };
    case 'manual_on': return { text: t('sim.log.manualOn'), tone: 'warn' };
    case 'manual_off': return { text: t('sim.log.manualOff'), tone: 'ok' };
  }
}

/** Met en forme un événement du moteur pour le journal (au moment de l'affichage, donc dans la langue courante). */
export function describeEvent(e: SimEvent, t: Translate): { text: string; tone: Tone } {
  switch (e.k) {
    case 'ready': return { text: t('sim.log.ready'), tone: 'info' };
    case 'takeoff': return { text: t('sim.log.takeoff'), tone: 'info' };
    case 'resurvey': return { text: t('sim.log.resurvey'), tone: 'info' };
    case 'landed': return { text: t('sim.log.landed', { analyzed: e.analyzed, toCheck: e.toCheck }), tone: 'ok' };
    case 'lowConfidence': return { text: t('sim.log.lowConfidence', { conf: e.conf }), tone: 'warn' };
    case 'detected': return { text: t('sim.log.detected', { crop: t(`sim.crop.${e.crop}`), sign: t(CROP_SIGN[e.crop]), conf: e.conf, gps: e.gps }), tone: 'ai' };
    case 'guideStart': return { text: t('sim.log.guideStart', { crop: t(`sim.crop.${e.crop}`).toLowerCase(), m: e.m }), tone: 'info' };
    case 'arrived': return { text: t('sim.log.arrived'), tone: 'ok' };
    case 'treated': return { text: t('sim.log.treated'), tone: 'ok' };
    case 'irrigation': return describeIrrigation(e.e, t);
  }
}

export const fmtTime = (t: number) => { const s = Math.floor(t); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
