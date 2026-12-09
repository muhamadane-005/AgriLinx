import type { ComponentType } from 'react';
import type { Role } from '../domain/types';
import {
  BarnIcon, ClientsIcon, DashboardIcon, DropIcon, DroneIcon, FieldsIcon, HistoryIcon, HomeIcon, InstallIcon, MapIcon, MissionsIcon,
  LeafIcon, ObservationsIcon, ProfileIcon, SyncIcon, UsersIcon,
} from '../ui/icons';

export interface NavItem {
  to: string;
  /** Clé de traduction du libellé. */
  label: string;
  icon: ComponentType;
  /** Correspondance exacte du chemin pour l'état « actif ». */
  end?: boolean;
  /** Affiché dans la barre du bas sur téléphone (5 au plus) ; les autres vont dans le menu du compte. */
  primary: boolean;
  /** Clé de traduction du titre de section dans le menu latéral. */
  group: string;
}

/** Administrateurs : gestion de la plateforme + accès à l'assistant d'installation (qu'ils peuvent utiliser). */
export const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'admin.nav.dashboard', icon: DashboardIcon, end: true, primary: true, group: 'nav.group.manage' },
  { to: '/admin/clients', label: 'admin.nav.clients', icon: ClientsIcon, primary: true, group: 'nav.group.manage' },
  { to: '/admin/drones', label: 'admin.nav.drones', icon: DroneIcon, primary: true, group: 'nav.group.manage' },
  { to: '/admin/farms', label: 'admin.nav.farms', icon: BarnIcon, primary: true, group: 'nav.group.manage' },
  { to: '/tech', label: 'admin.nav.install', icon: InstallIcon, primary: true, group: 'nav.group.field' },
  { to: '/sync', label: 'admin.nav.sync', icon: SyncIcon, primary: false, group: 'nav.group.field' },
  { to: '/ia', label: 'nav.ai', icon: LeafIcon, primary: false, group: 'nav.group.field' },
  { to: '/admin/users', label: 'admin.nav.users', icon: UsersIcon, primary: false, group: 'nav.group.admin' },
];

export const FARMER_NAV: NavItem[] = [
  { to: '/app', label: 'farmer.nav.home', icon: HomeIcon, end: true, primary: true, group: 'nav.group.farm' },
  { to: '/app/fields', label: 'farmer.nav.fields', icon: FieldsIcon, primary: true, group: 'nav.group.farm' },
  { to: '/app/observations', label: 'farmer.nav.observations', icon: ObservationsIcon, primary: true, group: 'nav.group.farm' },
  { to: '/app/missions', label: 'farmer.nav.missions', icon: MissionsIcon, primary: true, group: 'nav.group.farm' },
  { to: '/app/map', label: 'farmer.nav.map', icon: MapIcon, primary: true, group: 'nav.group.farm' },
  { to: '/app/irrigation', label: 'farmer.nav.irrigation', icon: DropIcon, primary: false, group: 'nav.group.tools' },
  { to: '/app/history', label: 'farmer.nav.history', icon: HistoryIcon, primary: false, group: 'nav.group.tools' },
  { to: '/ia', label: 'nav.ai', icon: LeafIcon, primary: false, group: 'nav.group.tools' },
  { to: '/app/profile', label: 'farmer.nav.profile', icon: ProfileIcon, primary: false, group: 'nav.group.account' },
];

/** Le technicien n'a qu'un seul espace (installations) : pas de menu latéral, mais un fil d'Ariane dans chaque page. */
export function navFor(role: Role): NavItem[] | null {
  if (role === 'super_admin' || role === 'admin') return ADMIN_NAV;
  if (role === 'farmer' || role === 'advisor') return FARMER_NAV;
  return null;
}
