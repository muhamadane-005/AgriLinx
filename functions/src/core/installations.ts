import type { Firestore } from 'firebase-admin/firestore';
import { writeAudit } from './audit';
import { DomainError } from './errors';
import { requireRole } from './permissions';
import type { Actor } from './types';

export interface FinalizeInput {
  clientId: string;
  farmId: string;
  /** Tant que la synchronisation réelle n'existe pas (phase 5), le technicien doit reconnaître qu'elle n'a pas été testée. */
  syncNotTestedAcknowledged: boolean;
  notes?: string;
}

export const REPORT_VERSION = 1;

/**
 * Valide et clôt une installation. Le rapport est construit PAR LE SERVEUR à partir des données
 * enregistrées (jamais depuis des valeurs envoyées par le navigateur).
 */
export async function finalizeInstallation(db: Firestore, actor: Actor, input: FinalizeInput) {
  requireRole(actor, ['super_admin', 'admin', 'technician']);
  const { clientId, farmId } = input;

  return db.runTransaction(async (tx) => {
    const instRef = db.doc(`installations/${clientId}`);
    const clientRef = db.doc(`clients/${clientId}`);
    const [clientSnap, farmSnap, instSnap, parcelsSnap, dronesSnap, techSnap] = await Promise.all([
      tx.get(clientRef), tx.get(db.doc(`farms/${farmId}`)), tx.get(instRef),
      tx.get(db.collection('parcels').where('farmId', '==', farmId)),
      tx.get(db.collection('drones').where('clientId', '==', clientId)),
      tx.get(db.doc(`users/${actor.uid}`)),
    ]);

    if (!clientSnap.exists) throw new DomainError('not_found', `Client introuvable : ${clientId}`);
    if (!farmSnap.exists) throw new DomainError('not_found', `Exploitation introuvable : ${farmId}`);
    const client = clientSnap.data()!;
    const farm = farmSnap.data()!;
    if (farm.clientId !== clientId) throw new DomainError('invalid', "Cette exploitation n'appartient pas à ce client");
    if (client.status === 'suspended') throw new DomainError('bad_state', 'Le compte client est suspendu');
    if (instSnap.exists && instSnap.data()!.status === 'completed') {
      throw new DomainError('conflict', 'Cette installation est déjà validée');
    }

    const parcels = parcelsSnap.docs.map((d) => d.data()).filter((p) => p.clientId === clientId);
    if (parcels.length === 0) throw new DomainError('bad_state', 'Aucune parcelle enregistrée pour cette exploitation');

    const drone = dronesSnap.docs.map((d) => d.data()).find((d) => d.status === 'associated' && d.farmId === farmId);
    if (!drone) throw new DomainError('bad_state', "Aucun drone associé à cette exploitation");

    if (input.syncNotTestedAcknowledged !== true) {
      throw new DomainError('invalid', "La synchronisation du drone n'a pas été testée : le technicien doit le reconnaître explicitement");
    }

    const now = new Date().toISOString();
    const totalArea = parcels.reduce((s, p) => s + (p.areaSquareMeters as number), 0);
    const notes = typeof input.notes === 'string' && input.notes.trim() ? input.notes.trim().slice(0, 1000) : undefined;
    const report = {
      version: REPORT_VERSION,
      generatedAt: now,
      client: { id: clientId, name: `${client.firstName ?? ''} ${client.lastName ?? ''}`.trim(), farmName: client.farmName, phone: client.phone, locality: client.locality },
      farm: { id: farmId, name: farm.name, ownerName: farm.ownerName, locality: farm.locality, ...(farm.center ? { center: farm.center } : {}) },
      parcels: parcels.map((p) => ({
        id: p.id, name: p.name, crop: p.crop, ...(p.variety ? { variety: p.variety } : {}), ...(p.plantedAt ? { plantedAt: p.plantedAt } : {}),
        areaSquareMeters: p.areaSquareMeters, surveyMethod: p.surveyMethod,
        ...(p.surveyAccuracyMeters !== undefined ? { surveyAccuracyMeters: p.surveyAccuracyMeters } : {}),
        ...(p.areaUncertaintySquareMeters !== undefined ? { areaUncertaintySquareMeters: p.areaUncertaintySquareMeters } : {}),
      })),
      totalAreaSquareMeters: totalArea,
      drone: { id: drone.agrilynxId, model: drone.model, manufacturerSerial: drone.manufacturerSerial, activationKeyFingerprint: drone.activationKeyFingerprint, ...(drone.config ? { config: drone.config } : {}) },
      technician: { uid: actor.uid, name: techSnap.data()?.displayName ?? actor.uid },
      syncTest: 'not_tested' as const,
      ...(notes ? { notes } : {}),
    };

    const installation = {
      clientId, farmId, status: 'completed' as const, completedAt: now, completedBy: actor.uid,
      origin: client.origin ?? 'production', report,
    };
    tx.set(instRef, installation);
    tx.update(clientRef, { status: 'install_done', updatedAt: now });
    writeAudit(tx, db, actor, { action: 'installation.finalize', target: { type: 'client', id: clientId }, details: { parcels: parcels.length, droneId: drone.agrilynxId } }, now);
    return installation;
  });
}
