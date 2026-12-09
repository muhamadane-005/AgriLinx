import type { DroneAction } from '../domain/droneRules';
import type {
  AuditEntry, Client, ClientStatus, Drone, DroneConfig, DroneHistoryEntry, Farm, FollowUp, FollowUpKind, Installation, Mission, Observation,
  ObservationStatus, Parcel, Role, SurveyMethod, UserProfile,
} from '../domain/types';

export type ApiErrorCode = 'not_found' | 'invalid' | 'forbidden' | 'conflict' | 'bad_state' | 'bad_activation' | 'network' | 'unknown';

export class ApiError extends Error {
  constructor(public code: ApiErrorCode, message?: string) {
    super(message ?? code);
  }
}

export interface ClientInput {
  firstName: string; lastName: string; farmName: string; phone: string; locality: string;
  acquiredAt?: string; technicianId?: string; status: ClientStatus;
  region?: string; preferredLocale?: UserProfile['locale'];
}
export interface FarmInput {
  clientId: string; name: string; ownerName: string; locality: string; description?: string;
  /** Position générale (GPS ou saisie), approximative. */
  center?: { lng: number; lat: number };
}
export interface RegisterDroneInput { manufacturerSerial: string; model: string }
export interface CreateUserInput { email: string; displayName: string; role: Role; clientId?: string; locale?: UserProfile['locale'] }
/** Configuration matérielle d'un drone (champs vides = non renseignés). */
export type DroneConfigInput = Pick<DroneConfig, 'camera' | 'gpsModule' | 'clock' | 'configStatus' | 'notes'>;

export interface ParcelInput {
  clientId: string; farmId: string; name: string; crop: string; variety?: string; plantedAt?: string;
  /** Contour ouvert ou fermé ; le serveur valide et recalcule la superficie. */
  ring: Array<{ lng: number; lat: number }>;
  surveyMethod: SurveyMethod;
  surveyAccuracyMeters?: number;
  areaUncertaintySquareMeters?: number;
  notes?: string;
}
export interface FinalizeInput { clientId: string; farmId: string; syncNotTestedAcknowledged: boolean; notes?: string }

export interface SetStatusInput {
  observationId: string; clientId: string; status: ObservationStatus;
  /** `error_report` : l'agriculteur signale que la détection est fausse. */
  kind: 'status_change' | 'error_report'; comment?: string;
}
export interface AddFollowUpInput { clientId: string; observationId: string; kind: Extract<FollowUpKind, 'comment' | 'intervention'>; comment: string }
export interface ProfilePrefs { locale: UserProfile['locale']; voice: UserProfile['voice'] }

export interface Counts { parcels: number; missions: number; observations: number }

/**
 * Contrat unique des opérations d'administration. Deux implémentations :
 * démonstration (mémoire, données fictives) et production (Firestore + Cloud Functions).
 */
export interface AdminApi {
  readonly mode: 'demo' | 'production';
  listClients(): Promise<Client[]>;
  saveClient(input: ClientInput, id?: string): Promise<Client>;
  listFarms(): Promise<Farm[]>;
  saveFarm(input: FarmInput, id?: string): Promise<Farm>;
  listDrones(): Promise<Drone[]>;
  droneHistory(droneId: string): Promise<DroneHistoryEntry[]>;
  /** Le secret d'activation n'est retourné qu'ici, une seule fois. */
  registerDrone(input: RegisterDroneInput): Promise<{ drone: Drone; activationSecret: string }>;
  droneAction(droneId: string, action: DroneAction, activationSecret?: string): Promise<void>;
  /** Configuration matérielle (technicien ou administrateur). Ne prouve rien sur la liaison réelle du drone. */
  saveDroneConfig(droneId: string, config: DroneConfigInput): Promise<void>;
  listUsers(): Promise<UserProfile[]>;
  /** Le mot de passe provisoire n'est retourné qu'ici, une seule fois. */
  createUser(input: CreateUserInput): Promise<{ uid: string; temporaryPassword: string }>;
  setUserDisabled(uid: string, disabled: boolean): Promise<void>;
  /** Un agriculteur doit passer `clientId` (les règles n'autorisent que ses propres parcelles). */
  listParcels(filter?: { clientId?: string; farmId?: string }): Promise<Parcel[]>;
  saveParcel(input: ParcelInput, id?: string): Promise<{ id: string; areaSquareMeters: number }>;
  deleteParcel(id: string): Promise<void>;
  getInstallation(clientId: string): Promise<Installation | null>;
  finalizeInstallation(input: FinalizeInput): Promise<Installation>;
  /** Espace agriculteur : toujours passer `clientId` (les règles n'autorisent que ses propres données). */
  listMissions(filter?: { clientId?: string }): Promise<Mission[]>;
  listObservations(filter?: { clientId?: string; missionId?: string; parcelId?: string }): Promise<Observation[]>;
  listFollowUps(filter?: { clientId?: string; observationId?: string }): Promise<FollowUp[]>;
  /** Change le statut ET trace le suivi, de façon atomique. */
  setObservationStatus(input: SetStatusInput): Promise<void>;
  addFollowUp(input: AddFollowUpInput): Promise<FollowUp>;
  getProfile(uid: string): Promise<UserProfile | null>;
  updateProfile(uid: string, prefs: ProfilePrefs): Promise<void>;
  /** Transforme un chemin de fichier (Storage) en adresse affichable ; null si indisponible. */
  resolveMedia(path: string): Promise<string | null>;
  recentAudit(limit: number): Promise<AuditEntry[]>;
  counts(): Promise<Counts>;
}
