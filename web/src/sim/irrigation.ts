/**
 * Régulation d'arrosage SIMULÉE (démonstration) : aucun capteur ni pompe réels ne sont pilotés ici.
 * Logique pure, sans React ni three.js, pour être testée et partagée entre la démo 3D et la page « Arrosage ».
 *
 * Règle : la pompe démarre sous le seuil bas, s'arrête au seuil haut, se verrouille si elle tourne trop longtemps
 * (protection contre un capteur bloqué) et peut être arrêtée à la main.
 */
export const IRRIGATION = {
  LOW: 30,
  HIGH: 70,
  /** Durée maximale de marche continue (secondes simulées) avant verrouillage de sécurité. */
  MAX_PUMP_SECONDS: 15,
  /** Pertes d'humidité du sol par seconde simulée (évaporation, absorption par les plantes). */
  DRY_RATE: 0.9,
  /** Gain d'humidité par seconde simulée quand la pompe marche. */
  PUMP_RATE: 4.6,
  /** Litres débités par seconde simulée. */
  LITRES_PER_SECOND: 12,
  MIN: 5,
  MAX: 96,
  /** Valeur sur laquelle le capteur reste bloqué pendant la panne simulée. */
  FAULT_READING: 22,
  /** Délai avant que le système signale que le capteur ne répond plus normalement. */
  FAULT_ALERT_SECONDS: 3,
} as const;

export type IrrigationEvent =
  | { kind: 'pump_on'; reading: number }
  | { kind: 'pump_off_high'; reading: number }
  | { kind: 'pump_off_manual' }
  | { kind: 'pump_off_safety' }
  | { kind: 'sensor_alert' }
  | { kind: 'sensor_fault_start' }
  | { kind: 'sensor_repaired' }
  | { kind: 'manual_on' }
  | { kind: 'manual_off' };

export interface IrrigationSnapshot {
  /** Humidité réelle du sol (%). */
  moisture: number;
  /** Valeur lue par le capteur : égale à l'humidité, sauf panne (valeur figée). */
  reading: number;
  pump: boolean;
  manual: boolean;
  fault: boolean;
  /** Verrouillage de sécurité après une marche trop longue. */
  locked: boolean;
  /** Alerte « capteur figé » déjà émise. */
  sensorAlert: boolean;
  litres: number;
}

/** Point de l'historique d'humidité (pour le graphique). */
export interface HistoryPoint { moisture: number; pump: boolean }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class IrrigationController {
  private moisture: number;
  private reading: number;
  private pump = false;
  private manual = false;
  private fault = false;
  private faultTime = 0;
  private sensorAlert = false;
  private locked = false;
  private pumpTime = 0;
  private litres = 0;

  constructor(initialMoisture = 55) {
    this.moisture = initialMoisture;
    this.reading = initialMoisture;
  }

  snapshot(): IrrigationSnapshot {
    return {
      moisture: this.moisture, reading: this.reading, pump: this.pump, manual: this.manual, fault: this.fault,
      locked: this.locked, sensorAlert: this.sensorAlert, litres: this.litres,
    };
  }

  /** Arrêt manuel : bloque l'arrosage tant qu'on ne repasse pas en automatique. */
  toggleManual(): IrrigationEvent[] {
    this.manual = !this.manual;
    return [{ kind: this.manual ? 'manual_on' : 'manual_off' }];
  }

  /** Panne simulée : le capteur reste bloqué sur une valeur basse. La réparation réarme aussi la sécurité. */
  toggleFault(): IrrigationEvent[] {
    if (!this.fault) {
      this.fault = true; this.faultTime = 0; this.sensorAlert = false; this.reading = IRRIGATION.FAULT_READING;
      return [{ kind: 'sensor_fault_start' }];
    }
    this.fault = false; this.locked = false; this.sensorAlert = false;
    return [{ kind: 'sensor_repaired' }];
  }

  /** Avance la simulation de `dt` secondes simulées ; renvoie les événements survenus (pour le journal). */
  step(dt: number): IrrigationEvent[] {
    const events: IrrigationEvent[] = [];
    this.moisture -= IRRIGATION.DRY_RATE * dt;
    if (this.pump) {
      this.moisture += IRRIGATION.PUMP_RATE * dt;
      this.litres += IRRIGATION.LITRES_PER_SECOND * dt;
      this.pumpTime += dt;
    }
    this.moisture = clamp(this.moisture, IRRIGATION.MIN, IRRIGATION.MAX);

    if (!this.fault) this.reading = this.moisture;
    else {
      this.faultTime += dt;
      if (this.faultTime > IRRIGATION.FAULT_ALERT_SECONDS && !this.sensorAlert) { this.sensorAlert = true; events.push({ kind: 'sensor_alert' }); }
    }

    const setPump = (on: boolean, ev: IrrigationEvent) => { if (this.pump === on) return; this.pump = on; this.pumpTime = 0; events.push(ev); };
    if (this.manual && this.pump) setPump(false, { kind: 'pump_off_manual' });
    if (!this.manual && !this.locked && !this.pump && this.reading < IRRIGATION.LOW) setPump(true, { kind: 'pump_on', reading: Math.round(this.reading) });
    if (this.pump && this.reading >= IRRIGATION.HIGH) setPump(false, { kind: 'pump_off_high', reading: Math.round(this.reading) });
    if (this.pump && this.pumpTime > IRRIGATION.MAX_PUMP_SECONDS) { setPump(false, { kind: 'pump_off_safety' }); this.locked = true; }
    return events;
  }
}
