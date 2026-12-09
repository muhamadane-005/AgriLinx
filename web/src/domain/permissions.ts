import { DomainError } from './errors';
import type { DroneAction } from './droneRules';
import type { Role } from './types';

// COPIE de functions/src/core/permissions.ts — toute modification doit être faite dans les deux.
export interface Actor { uid: string; role: Role }

const ADMINS: Role[] = ['super_admin', 'admin'];

export function requireRole(actor: Actor, allowed: Role[]): void {
  if (!allowed.includes(actor.role)) throw new DomainError('forbidden', `Le rôle « ${actor.role} » n'est pas autorisé pour cette opération`);
}

/** Les techniciens peuvent installer (associer / désassocier / réaffecter) ; le reste est réservé aux administrateurs. */
export function requireDroneActionRole(actor: Actor, action: DroneAction): void {
  const fieldActions = ['associate', 'disassociate', 'reassign'];
  requireRole(actor, fieldActions.includes(action.type) ? [...ADMINS, 'technician'] : ADMINS);
}

/**
 * Qui peut créer quel compte :
 * - super_admin : tous les rôles ; admin : technicien, agriculteur, conseiller ;
 * - technicien : uniquement des agriculteurs (création du compte client lors de l'installation).
 */
export function canCreateRole(actor: Actor, target: Role): boolean {
  if (actor.role === 'super_admin') return true;
  if (actor.role === 'admin') return target !== 'admin' && target !== 'super_admin';
  if (actor.role === 'technician') return target === 'farmer';
  return false;
}

export function canManageUser(actor: Actor, targetRole: Role): boolean {
  if (actor.role === 'super_admin') return true;
  if (actor.role === 'admin') return targetRole !== 'admin' && targetRole !== 'super_admin';
  return false;
}
