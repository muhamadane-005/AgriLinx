import type { ClientStatus } from './types';

/** Ordre du cycle d'installation, utilisé pour l'affichage et le graphique. */
export const CLIENT_STATUSES: ClientStatus[] = [
  'prospect', 'registered', 'install_planned', 'configuring', 'install_done', 'active', 'suspended',
];

export const PENDING_INSTALL: ClientStatus[] = ['install_planned', 'configuring'];
