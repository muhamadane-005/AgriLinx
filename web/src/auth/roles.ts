import { STAFF_ROLES, type Role } from '../domain/types';

export function homePathFor(role: Role): string {
  switch (role) {
    case 'super_admin':
    case 'admin':
      return '/admin';
    case 'technician':
      return '/tech';
    default:
      return '/app';
  }
}

export const ROUTE_ROLES = {
  admin: ['super_admin', 'admin'] as Role[],
  tech: ['super_admin', 'admin', 'technician'] as Role[],
  app: ['farmer', 'advisor'] as Role[],
  /** Pages ouvertes à tout compte connecté. */
  any: ['super_admin', 'admin', 'technician', 'farmer', 'advisor'] as Role[],
};

export function isStaff(role: Role): boolean {
  return STAFF_ROLES.includes(role);
}

export function isRole(value: unknown): value is Role {
  return (
    value === 'super_admin' || value === 'admin' || value === 'technician' ||
    value === 'farmer' || value === 'advisor'
  );
}
