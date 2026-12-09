import { useCallback, useEffect, useRef, useState } from 'react';
import { IrrigationController, type HistoryPoint, type IrrigationEvent, type IrrigationSnapshot } from './irrigation';

export interface IrrigationLogEntry { id: number; at: number; event: IrrigationEvent }

/**
 * Fait tourner la régulation d'arrosage SIMULÉE en temps réel (page « Arrosage » de la démonstration).
 * 1 s réelle = `speed` s simulées ; l'état est publié 4 fois par seconde.
 */
export function useIrrigationSim(speed = 2) {
  const ctl = useRef<IrrigationController | null>(null);
  if (!ctl.current) ctl.current = new IrrigationController(55);
  const clock = useRef(0);
  const nextId = useRef(1);
  const [snapshot, setSnapshot] = useState<IrrigationSnapshot>(() => ctl.current!.snapshot());
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [log, setLog] = useState<IrrigationLogEntry[]>([]);

  const push = useCallback((events: IrrigationEvent[]) => {
    if (!events.length) return;
    setLog((l) => [...events.map((event) => ({ id: nextId.current++, at: clock.current, event })).reverse(), ...l].slice(0, 30));
  }, []);

  useEffect(() => {
    const tick = 250;
    const h = window.setInterval(() => {
      const c = ctl.current!;
      const dt = (tick / 1000) * speed;
      clock.current += dt;
      push(c.step(dt));
      const s = c.snapshot();
      setSnapshot(s);
      setHistory((hist) => [...hist, { moisture: s.moisture, pump: s.pump }].slice(-120));
    }, tick);
    return () => window.clearInterval(h);
  }, [speed, push]);

  const toggleManual = useCallback(() => { push(ctl.current!.toggleManual()); setSnapshot(ctl.current!.snapshot()); }, [push]);
  const toggleFault = useCallback(() => { push(ctl.current!.toggleFault()); setSnapshot(ctl.current!.snapshot()); }, [push]);
  return { snapshot, history, log, toggleManual, toggleFault };
}
