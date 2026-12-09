import { useMemo } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { createDevicePositionSource, createSimulatedPositionSource, type PositionSource } from './position';

/** Démo : parcours SIMULÉ (identifié comme tel). Production : GPS réel de l'appareil. Jamais de mélange. */
export function usePositionSource(): PositionSource {
  const { service } = useAuth();
  return useMemo(() => (service.mode === 'demo' ? createSimulatedPositionSource() : createDevicePositionSource()), [service.mode]);
}
