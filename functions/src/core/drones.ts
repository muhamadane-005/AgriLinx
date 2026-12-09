import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { fingerprintOf, generateActivationSecret, hashSecret, verifySecret } from './activation';
import { writeAudit } from './audit';
import { nextDroneState } from './droneRules';
import { normalizeDroneConfig } from './droneConfig';
import { DomainError } from './errors';
import { requireDroneActionRole, requireRole } from './permissions';
import type { Actor, DroneAction, DroneDoc } from './types';

const nowIso = () => new Date().toISOString();
const orDelete = (v: string | null) => (v === null ? FieldValue.delete() : v);

export interface RegisterDroneInput { manufacturerSerial: string; model: string }

/**
 * Enregistre un drone en inventaire. Retourne le secret d'activation EN CLAIR une seule fois :
 * il n'est stocké nulle part (seule son empreinte l'est).
 */
export async function registerDrone(db: Firestore, actor: Actor, input: RegisterDroneInput, origin: 'demo' | 'production' = 'production') {
  requireRole(actor, ['super_admin', 'admin']);
  const serial = input.manufacturerSerial?.trim();
  const model = input.model?.trim();
  if (!serial || !model) throw new DomainError('invalid', 'Numéro de série et modèle obligatoires');

  const secret = generateActivationSecret();
  const hash = hashSecret(secret);

  const droneId = await db.runTransaction(async (tx) => {
    const serialRef = db.doc(`droneSerials/${encodeURIComponent(serial.toLowerCase())}`);
    const counterRef = db.doc('counters/drones');
    const [serialSnap, counterSnap] = await Promise.all([tx.get(serialRef), tx.get(counterRef)]);
    if (serialSnap.exists) throw new DomainError('conflict', `Le numéro de série « ${serial} » est déjà enregistré`);

    const n = ((counterSnap.data()?.value as number | undefined) ?? 0) + 1;
    const id = `AGL-${String(n).padStart(6, '0')}`;
    const now = nowIso();
    const drone: DroneDoc = {
      agrilynxId: id, manufacturerSerial: serial, model, status: 'in_stock',
      activationKeyFingerprint: fingerprintOf(hash), origin, createdAt: now, updatedAt: now,
    };
    tx.set(db.doc(`drones/${id}`), drone);
    tx.set(db.doc(`droneSecrets/${id}`), { hash, createdAt: now });
    tx.set(serialRef, { droneId: id });
    tx.set(counterRef, { value: n });
    tx.set(db.collection(`drones/${id}/history`).doc(), { at: now, by: actor.uid, action: 'registered', to: { status: 'in_stock' } });
    writeAudit(tx, db, actor, { action: 'drone.register', target: { type: 'drone', id }, details: { model } }, now);
    return id;
  });

  return { droneId, activationSecret: secret };
}

/**
 * Enregistre la configuration matérielle d'un drone. Les administrateurs le font sur tout drone ; un technicien
 * seulement sur un drone ASSOCIÉ à un client (pas sur l'inventaire). Ne teste ni n'affirme aucune liaison réelle.
 */
export async function saveDroneConfig(db: Firestore, actor: Actor, droneId: string, rawConfig: unknown) {
  requireRole(actor, ['super_admin', 'admin', 'technician']);
  const config = normalizeDroneConfig(rawConfig);
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`drones/${droneId}`);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new DomainError('not_found', `Drone introuvable : ${droneId}`);
    const drone = snap.data() as DroneDoc;
    if (actor.role === 'technician' && drone.status !== 'associated') {
      throw new DomainError('forbidden', 'Un technicien ne configure que les drones associés à un client');
    }
    if (drone.status === 'retired') throw new DomainError('bad_state', 'Ce drone est retiré du service');
    const now = nowIso();
    tx.update(ref, { config: { ...config, updatedAt: now, updatedBy: actor.uid }, updatedAt: now });
    writeAudit(tx, db, actor, { action: 'drone.config', target: { type: 'drone', id: droneId } }, now);
    return { droneId };
  });
}

export interface DroneActionInput { droneId: string; action: DroneAction; activationSecret?: string }

export async function applyDroneAction(db: Firestore, actor: Actor, input: DroneActionInput) {
  const { droneId, action, activationSecret } = input;
  requireDroneActionRole(actor, action);

  return db.runTransaction(async (tx) => {
    const droneRef = db.doc(`drones/${droneId}`);
    const droneSnap = await tx.get(droneRef);
    if (!droneSnap.exists) throw new DomainError('not_found', `Drone introuvable : ${droneId}`);
    const drone = droneSnap.data() as DroneDoc;

    const targetsOwner = action.type === 'associate' || action.type === 'reassign';
    let newClientRef; let newClient;
    if (targetsOwner) {
      if (!activationSecret) throw new DomainError('bad_activation', "Le secret d'activation du drone est requis");
      const secretSnap = await tx.get(db.doc(`droneSecrets/${droneId}`));
      const hash = secretSnap.data()?.hash as string | undefined;
      if (!hash || !verifySecret(activationSecret, hash)) {
        throw new DomainError('bad_activation', "Secret d'activation invalide : l'identité du drone n'est pas prouvée");
      }
      newClientRef = db.doc(`clients/${action.clientId}`);
      const farmSnap = await tx.get(db.doc(`farms/${action.farmId}`));
      newClient = await tx.get(newClientRef);
      if (!newClient.exists) throw new DomainError('not_found', `Client introuvable : ${action.clientId}`);
      if (!farmSnap.exists) throw new DomainError('not_found', `Exploitation introuvable : ${action.farmId}`);
      if (farmSnap.data()?.clientId !== action.clientId) {
        throw new DomainError('invalid', "Cette exploitation n'appartient pas à ce client");
      }
      if (newClient.data()?.status === 'suspended') throw new DomainError('bad_state', 'Le compte client est suspendu');
      const existing = newClient.data()?.droneId as string | undefined;
      if (existing && existing !== droneId) {
        throw new DomainError('conflict', `Ce client a déjà un drone actif (${existing}) : désassociez-le d'abord`);
      }
    }
    const oldClientRef = drone.clientId ? db.doc(`clients/${drone.clientId}`) : undefined;
    const oldClientSnap = oldClientRef ? await tx.get(oldClientRef) : undefined;

    const patch = nextDroneState(drone, action); // lève bad_state / invalid si interdit
    const now = nowIso();

    tx.update(droneRef, {
      status: patch.status, clientId: orDelete(patch.clientId), farmId: orDelete(patch.farmId),
      statusBeforeSuspension: orDelete(patch.statusBeforeSuspension), updatedAt: now,
    });
    // Le client perd son drone s'il n'en est plus le propriétaire ; le nouveau le reçoit.
    if (oldClientRef && oldClientSnap?.exists && patch.clientId !== drone.clientId) {
      tx.update(oldClientRef, { droneId: FieldValue.delete(), updatedAt: now });
    }
    if (newClientRef && patch.clientId) tx.update(newClientRef, { droneId: droneId, updatedAt: now });

    tx.set(db.collection(`drones/${droneId}/history`).doc(), {
      at: now, by: actor.uid, action: action.type,
      from: { status: drone.status, clientId: drone.clientId ?? null, farmId: drone.farmId ?? null },
      to: { status: patch.status, clientId: patch.clientId, farmId: patch.farmId },
      ...(action.type === 'suspend' ? { note: action.reason } : {}),
    });
    writeAudit(tx, db, actor, { action: `drone.${action.type}`, target: { type: 'drone', id: droneId } }, now);
    return { droneId, status: patch.status };
  });
}
