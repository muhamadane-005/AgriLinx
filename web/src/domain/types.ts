/**
 * Modèle de données AgriLYNX (voir docs/MODELE_DONNEES.md).
 * Les dates sont des chaînes ISO 8601 en UTC. Les géométries suivent GeoJSON (WGS84, [lon, lat]).
 * Les fichiers lourds (vidéos, captures) ne sont JAMAIS dans Firestore : seuls leurs chemins Storage y figurent.
 */

export type Role = 'super_admin' | 'admin' | 'technician' | 'farmer' | 'advisor';
export const STAFF_ROLES: Role[] = ['super_admin', 'admin', 'technician'];

export type ISODate = string;

export type DataOrigin = 'demo' | 'production';
interface Base {
  id: string;
  createdAt: ISODate;
  updatedAt: ISODate;
  /** Les données de démonstration sont toujours identifiées et jamais mélangées à la production. */
  origin: DataOrigin;
}

export type ClientStatus =
  | 'prospect' | 'registered' | 'install_planned' | 'configuring'
  | 'install_done' | 'active' | 'suspended';

export interface Client extends Base {
  firstName: string;
  lastName: string;
  farmName: string;
  phone: string;
  locality: string;
  /** Région administrative (facultatif). */
  region?: string;
  /** Langue préférée de l'agriculteur, relevée à l'installation (la préférence du compte reste modifiable par lui). */
  preferredLocale?: UserProfile['locale'];
  acquiredAt?: ISODate;
  droneId?: string;
  technicianId?: string;
  status: ClientStatus;
}

export type DroneStatus = 'in_stock' | 'sold' | 'associated' | 'suspended' | 'retired';

/** Source de l'heure du drone. */
export type DroneClock = 'integrated_gnss' | 'rtc' | 'to_verify';
/**
 * État de configuration relevé par le technicien. C'est un suivi ADMINISTRATIF : « vérifié » ne veut pas dire
 * que la liaison radio ou la synchronisation fonctionnent (voir `syncTest` du rapport d'installation).
 */
export type DroneConfigStatus = 'awaiting_config' | 'to_test' | 'verified';
export interface DroneConfig {
  camera?: string;
  gpsModule?: string;
  clock?: DroneClock;
  configStatus?: DroneConfigStatus;
  notes?: string;
  updatedAt?: ISODate;
  updatedBy?: string;
}
export const DRONE_CLOCKS: DroneClock[] = ['integrated_gnss', 'rtc', 'to_verify'];
export const DRONE_CONFIG_STATUSES: DroneConfigStatus[] = ['awaiting_config', 'to_test', 'verified'];

export interface Drone extends Base {
  agrilynxId: string;
  manufacturerSerial: string;
  model: string;
  soldAt?: ISODate;
  clientId?: string;
  farmId?: string;
  status: DroneStatus;
  lastSyncAt?: ISODate;
  firmwareVersion?: string;
  /** Configuration matérielle saisie à l'installation. */
  config?: DroneConfig;
  statusBeforeSuspension?: DroneStatus;
  /** Empreinte de la clé publique d'activation (jamais la clé privée). */
  activationKeyFingerprint?: string;
}

export interface Farm extends Base {
  clientId: string;
  name: string;
  ownerName: string;
  locality: string;
  /** Position générale (point GeoJSON), approximative. */
  center?: { lng: number; lat: number };
  description?: string;
}

export type SurveyMethod = 'gps_walk' | 'map_draw' | 'import';

export interface Parcel extends Base {
  clientId: string;
  farmId: string;
  name: string;
  crop: string;
  variety?: string;
  plantedAt?: ISODate;
  /**
   * Contour fermé (premier point = dernier), WGS84. Firestore interdit les tableaux imbriqués : on stocke donc
   * des points {lng, lat} ; `toGeoJSONPolygon` (geo/importers) produit le GeoJSON standard à l'export.
   */
  ring: Array<{ lng: number; lat: number }>;
  /** Calculée et stockée par le serveur (méthode géodésique) ; jamais saisie. */
  areaSquareMeters: number;
  /** Précision moyenne estimée du relevé (m). Jamais présentée comme cadastrale. */
  surveyAccuracyMeters?: number;
  /** Ordre de grandeur de l'incertitude sur la superficie (m²). */
  areaUncertaintySquareMeters?: number;
  surveyMethod: SurveyMethod;
  notes?: string;
}

export type MissionStatus =
  | 'recorded' | 'transferring' | 'uploaded' | 'validating'
  | 'processing' | 'review_required' | 'completed' | 'failed';

export interface Mission extends Base {
  clientId: string;
  droneId: string;
  parcelIds: string[];
  startedAt: ISODate;
  endedAt?: ISODate;
  status: MissionStatus;
  /** Chemins Cloud Storage (vidéos, télémétrie, manifeste). */
  storagePaths: string[];
  manifestVersion?: string;
  errorMessage?: string;
}

export type ObservationStatus =
  | 'new' | 'to_review' | 'verified' | 'monitoring' | 'resolved' | 'unconfirmed';

/** Symptômes apparents reconnus ; les textes d'explication sont dans les catalogues de langue (symptom.<code>.*). */
export type SymptomCode =
  | 'yellowing' | 'discoloration' | 'leaf_spots' | 'wilting' | 'necrosis' | 'deformation' | 'growth_anomaly' | 'other';

export interface Observation extends Base {
  clientId: string;
  missionId: string;
  parcelId: string;
  imagePath: string;
  sourceVideoPath: string;
  videoTimeSeconds: number;
  symptom: SymptomCode;
  confidence: number;
  position?: { lng: number; lat: number };
  /** Rayon d'incertitude en mètres. Absent = position du drone seulement, localisation approximative. */
  positionUncertaintyMeters?: number;
  positionSource: 'plant_estimate' | 'drone_position';
  modelVersion: string;
  /** Classe prédite par le modèle (ex. « rust »). ABSENTE tant qu'aucun modèle réel n'est connecté : jamais déduite du symptôme. */
  predictedClass?: string;
  /** Vrai si produit par un modèle simulé (jamais présenté comme un résultat réel). */
  simulated: boolean;
  status: ObservationStatus;
}

export type LanguageVoicePreference = 'recorded_audio' | 'synthesis' | 'off';
export interface UserProfile extends Base {
  email: string;
  displayName: string;
  role: Role;
  /** Rattachement au client (obligatoire pour farmer). */
  clientId?: string;
  locale: 'fr' | 'en' | 'wo' | 'ser' | 'ff';
  voice: LanguageVoicePreference;
  disabled?: boolean;
}

export type FollowUpKind = 'comment' | 'intervention' | 'error_report' | 'status_change';

export interface FollowUp extends Base {
  clientId: string;
  observationId: string;
  authorId: string;
  kind: FollowUpKind;
  comment: string;
  /** Pour `status_change` et `error_report` : le statut appliqué. */
  statusTo?: ObservationStatus;
}

export interface DroneHistoryEntry {
  at: ISODate;
  by: string;
  action: 'registered' | 'associate' | 'disassociate' | 'reassign' | 'suspend' | 'reactivate' | 'retire';
  from?: { status: DroneStatus; clientId: string | null; farmId: string | null };
  to: { status: DroneStatus; clientId?: string | null; farmId?: string | null };
  note?: string;
}

export interface AuditEntry {
  id: string;
  at: ISODate;
  actorUid: string;
  actorRole: Role;
  action: string;
  target: { type: string; id: string };
}

export interface InstallationReport {
  version: number;
  generatedAt: ISODate;
  client: { id: string; name: string; farmName: string; phone: string; locality: string };
  farm: { id: string; name: string; ownerName: string; locality: string; center?: { lng: number; lat: number } };
  parcels: Array<{
    id: string; name: string; crop: string; variety?: string; plantedAt?: ISODate; areaSquareMeters: number;
    surveyMethod: SurveyMethod; surveyAccuracyMeters?: number; areaUncertaintySquareMeters?: number;
  }>;
  totalAreaSquareMeters: number;
  drone: { id: string; model: string; manufacturerSerial: string; activationKeyFingerprint: string; config?: DroneConfig };
  technician: { uid: string; name: string };
  /** Tant que la synchronisation réelle n'existe pas, le test n'est jamais présenté comme réussi. */
  syncTest: 'not_tested';
  notes?: string;
}

export interface Installation {
  clientId: string;
  farmId: string;
  status: 'completed';
  completedAt: ISODate;
  completedBy: string;
  origin: DataOrigin;
  report: InstallationReport;
}
