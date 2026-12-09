import { DomainError } from './errors';
import type { Drone, DroneStatus } from './types';

// COPIE de functions/src/core/droneRules.ts — toute modification doit être faite dans les deux (voir docs/ARCHITECTURE.md).
export type DroneAction =
  | { type: 'associate'; clientId: string; farmId: string }
  | { type: 'disassociate' }
  | { type: 'reassign'; clientId: string; farmId: string }
  | { type: 'suspend'; reason: string }
  | { type: 'reactivate' }
  | { type: 'retire' };

/**
 * Cycle de vie d'un drone (fonction pure, testée). Un drone n'a qu'un seul propriétaire actif :
 * il faut le désassocier avant de l'associer ailleurs, ou utiliser « reassign » (opération atomique).
 */
export interface DronePatch {
  status: DroneStatus;
  clientId: string | null;
  farmId: string | null;
  statusBeforeSuspension: DroneStatus | null;
}

export function nextDroneState(drone: Pick<Drone, 'status' | 'clientId' | 'farmId' | 'statusBeforeSuspension'>, action: DroneAction): DronePatch {
  const keep = { clientId: drone.clientId ?? null, farmId: drone.farmId ?? null, statusBeforeSuspension: null };
  const bad = (msg: string) => new DomainError('bad_state', `${msg} (statut actuel : ${drone.status})`);

  switch (action.type) {
    case 'associate':
      if (drone.status !== 'in_stock' && drone.status !== 'sold') {
        throw bad(drone.status === 'associated'
          ? 'Ce drone est déjà associé : désassociez-le ou utilisez la réaffectation'
          : 'Ce drone ne peut pas être associé');
      }
      return { status: 'associated', clientId: action.clientId, farmId: action.farmId, statusBeforeSuspension: null };

    case 'disassociate':
      if (drone.status !== 'associated') throw bad('Seul un drone associé peut être désassocié');
      return { status: 'in_stock', clientId: null, farmId: null, statusBeforeSuspension: null };

    case 'reassign':
      if (drone.status !== 'associated') throw bad('Seul un drone associé peut être réaffecté');
      if (drone.clientId === action.clientId && drone.farmId === action.farmId) {
        throw new DomainError('invalid', 'Le drone est déjà associé à ce client et à cette exploitation');
      }
      return { status: 'associated', clientId: action.clientId, farmId: action.farmId, statusBeforeSuspension: null };

    case 'suspend':
      if (drone.status === 'suspended' || drone.status === 'retired') throw bad('Ce drone ne peut pas être suspendu');
      if (!action.reason.trim()) throw new DomainError('invalid', 'Un motif de suspension est obligatoire');
      return { ...keep, status: 'suspended', statusBeforeSuspension: drone.status };

    case 'reactivate':
      if (drone.status !== 'suspended') throw bad('Seul un drone suspendu peut être réactivé');
      return { ...keep, status: drone.statusBeforeSuspension ?? 'in_stock', statusBeforeSuspension: null };

    case 'retire':
      if (drone.status !== 'in_stock' && drone.status !== 'suspended') {
        throw bad('Seul un drone en stock ou suspendu peut être retiré du service');
      }
      return { status: 'retired', clientId: null, farmId: null, statusBeforeSuspension: null };
  }
}
