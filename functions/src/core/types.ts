export type Role = 'super_admin' | 'admin' | 'technician' | 'farmer' | 'advisor';
export type DroneStatus = 'in_stock' | 'sold' | 'associated' | 'suspended' | 'retired';

export interface Actor { uid: string; role: Role }

export interface DroneDoc {
  agrilynxId: string;
  manufacturerSerial: string;
  model: string;
  status: DroneStatus;
  clientId?: string;
  farmId?: string;
  /** Statut à restaurer après une suspension. */
  statusBeforeSuspension?: DroneStatus;
  activationKeyFingerprint: string;
  origin: 'demo' | 'production';
  createdAt: string;
  updatedAt: string;
  soldAt?: string;
  lastSyncAt?: string;
  firmwareVersion?: string;
  /** Configuration matérielle saisie à l'installation (suivi administratif, pas un test de liaison). */
  config?: Record<string, unknown>;
}

export interface Owner { clientId?: string; farmId?: string }

export type DroneAction =
  | { type: 'associate'; clientId: string; farmId: string }
  | { type: 'disassociate' }
  | { type: 'reassign'; clientId: string; farmId: string }
  | { type: 'suspend'; reason: string }
  | { type: 'reactivate' }
  | { type: 'retire' };
