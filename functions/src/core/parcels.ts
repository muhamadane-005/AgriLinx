import type { Firestore } from 'firebase-admin/firestore';
import { writeAudit } from './audit';
import { DomainError } from './errors';
import { areaSquareMeters } from './geo/area';
import { closeRing, openRing, type Ring } from './geo/types';
import { validateRing } from './geo/validate';
import { requireRole } from './permissions';
import type { Actor } from './types';

export type SurveyMethod = 'gps_walk' | 'map_draw' | 'import';
const METHODS: SurveyMethod[] = ['gps_walk', 'map_draw', 'import'];

export interface ParcelInput {
  clientId: string;
  farmId: string;
  name: string;
  crop: string;
  variety?: string;
  plantedAt?: string;
  ring: Ring;
  surveyMethod: SurveyMethod;
  surveyAccuracyMeters?: number;
  areaUncertaintySquareMeters?: number;
  notes?: string;
}

const MESSAGES: Record<string, string> = {
  too_few_points: 'au moins 3 sommets sont nécessaires',
  duplicate_points: 'des sommets sont confondus',
  out_of_range: 'des coordonnées sont invalides',
  self_intersection: 'le contour se croise',
  zero_area: 'la superficie est nulle',
};

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const optNum = (v: unknown, field: string): number | undefined => {
  if (v === undefined || v === null) return undefined;
  if (!isNum(v) || v < 0) throw new DomainError('invalid', `${field} invalide`);
  return v;
};
const optStr = (v: unknown, max = 500): string | undefined => {
  if (typeof v !== 'string' || !v.trim()) return undefined;
  return v.trim().slice(0, max);
};

/**
 * Crée ou modifie une parcelle. Le serveur est l'autorité : il valide la géométrie et RECALCULE la
 * superficie (la valeur envoyée par le navigateur n'est jamais stockée). Les limites ne sont modifiables
 * que par le personnel, avec trace d'audit ; clientId et farmId ne changent jamais après création.
 */
export async function saveParcel(db: Firestore, actor: Actor, input: ParcelInput, id?: string) {
  requireRole(actor, ['super_admin', 'admin', 'technician']);
  const name = optStr(input?.name, 120);
  const crop = optStr(input?.crop, 120);
  if (!name || !crop) throw new DomainError('invalid', 'Nom de la parcelle et culture obligatoires');
  if (!METHODS.includes(input.surveyMethod)) throw new DomainError('invalid', 'Méthode de relevé inconnue');
  if (!Array.isArray(input.ring) || input.ring.some((p) => !p || typeof p.lng !== 'number' || typeof p.lat !== 'number')) {
    throw new DomainError('invalid', 'Contour invalide');
  }
  if (input.plantedAt !== undefined && Number.isNaN(Date.parse(input.plantedAt))) throw new DomainError('invalid', 'Date de plantation invalide');

  const open = openRing(input.ring.map(({ lng, lat }) => ({ lng, lat })));
  const check = validateRing(open);
  if (!check.ok) {
    throw new DomainError('invalid', `Géométrie refusée : ${check.errors.map((e) => MESSAGES[e] ?? e).join(', ')}`);
  }
  const area = areaSquareMeters(open);

  const farm = await db.doc(`farms/${input.farmId}`).get();
  if (!farm.exists) throw new DomainError('not_found', `Exploitation introuvable : ${input.farmId}`);
  if (farm.data()!.clientId !== input.clientId) throw new DomainError('invalid', "Cette exploitation n'appartient pas à ce client");

  const now = new Date().toISOString();
  const ref = id ? db.doc(`parcels/${id}`) : db.collection('parcels').doc();
  const fields = {
    name, crop, ring: closeRing(open), areaSquareMeters: area, surveyMethod: input.surveyMethod,
    ...(optStr(input.variety, 120) ? { variety: optStr(input.variety, 120) } : {}),
    ...(input.plantedAt ? { plantedAt: input.plantedAt } : {}),
    ...(optNum(input.surveyAccuracyMeters, 'Précision') !== undefined ? { surveyAccuracyMeters: input.surveyAccuracyMeters } : {}),
    ...(optNum(input.areaUncertaintySquareMeters, 'Incertitude') !== undefined ? { areaUncertaintySquareMeters: input.areaUncertaintySquareMeters } : {}),
    ...(optStr(input.notes, 1000) ? { notes: optStr(input.notes, 1000) } : {}),
    updatedAt: now, updatedBy: actor.uid,
  };

  await db.runTransaction(async (tx) => {
    if (id) {
      const prev = await tx.get(ref);
      if (!prev.exists) throw new DomainError('not_found', `Parcelle introuvable : ${id}`);
      if (prev.data()!.clientId !== input.clientId || prev.data()!.farmId !== input.farmId) {
        throw new DomainError('invalid', "Une parcelle ne peut pas changer d'exploitation");
      }
      tx.set(ref, { ...fields, id: ref.id, clientId: input.clientId, farmId: input.farmId, origin: prev.data()!.origin, createdAt: prev.data()!.createdAt, createdBy: prev.data()!.createdBy });
    } else {
      tx.set(ref, { ...fields, id: ref.id, clientId: input.clientId, farmId: input.farmId, origin: farm.data()!.origin ?? 'production', createdAt: now, createdBy: actor.uid });
    }
    writeAudit(tx, db, actor, { action: id ? 'parcel.update' : 'parcel.create', target: { type: 'parcel', id: ref.id }, details: { areaSquareMeters: Math.round(area) } }, now);
  });
  return { id: ref.id, areaSquareMeters: area, warnings: check.warnings };
}

export async function deleteParcel(db: Firestore, actor: Actor, id: string) {
  requireRole(actor, ['super_admin', 'admin']);
  const ref = db.doc(`parcels/${id}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new DomainError('not_found', `Parcelle introuvable : ${id}`);
    tx.delete(ref);
    writeAudit(tx, db, actor, { action: 'parcel.delete', target: { type: 'parcel', id } }, new Date().toISOString());
  });
  return { id };
}
