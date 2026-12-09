import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { applyDroneAction, registerDrone, saveDroneConfig } from './core/drones';
import { DomainError } from './core/errors';
import { finalizeInstallation } from './core/installations';
import { deleteParcel, saveParcel } from './core/parcels';
import { createUserAccount, setUserDisabled } from './core/users';
import type { Actor, DroneAction, Role } from './core/types';

initializeApp();
const db = getFirestore();
const auth = getAuth();
const OPTS = { region: 'europe-west1' } as const;
const STAFF: Role[] = ['super_admin', 'admin', 'technician'];

function actorOf(req: CallableRequest): Actor {
  const role = req.auth?.token.role as Role | undefined;
  if (!req.auth || !role || !STAFF.includes(role)) throw new HttpsError('permission-denied', 'Accès réservé au personnel AgriLYNX');
  return { uid: req.auth.uid, role };
}

const HTTPS_CODE: Record<DomainError['code'], 'not-found' | 'invalid-argument' | 'permission-denied' | 'already-exists' | 'failed-precondition'> = {
  not_found: 'not-found', invalid: 'invalid-argument', forbidden: 'permission-denied',
  conflict: 'already-exists', bad_state: 'failed-precondition', bad_activation: 'permission-denied',
};

/** Convertit les erreurs métier en erreurs HTTPS ; les erreurs inattendues ne fuient pas de détails. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DomainError) throw new HttpsError(HTTPS_CODE[e.code], e.message, { code: e.code });
    if (e instanceof HttpsError) throw e;
    console.error('Erreur inattendue', e);
    throw new HttpsError('internal', 'Erreur interne. Consultez les journaux du serveur.');
  }
}

export const createUser = onCall(OPTS, (req) =>
  guard(() => createUserAccount(db, auth, actorOf(req), req.data)));

export const setUserDisabledFn = onCall(OPTS, (req) =>
  guard(() => setUserDisabled(db, auth, actorOf(req), String(req.data?.uid ?? ''), !!req.data?.disabled)));

export const registerDroneFn = onCall(OPTS, (req) =>
  guard(() => registerDrone(db, actorOf(req), req.data)));

export const droneActionFn = onCall(OPTS, (req) =>
  guard(() => applyDroneAction(db, actorOf(req), {
    droneId: String(req.data?.droneId ?? ''),
    action: req.data?.action as DroneAction,
    activationSecret: req.data?.activationSecret,
  })));

export const saveDroneConfigFn = onCall(OPTS, (req) =>
  guard(() => saveDroneConfig(db, actorOf(req), String(req.data?.droneId ?? ''), req.data?.config)));

export const saveParcelFn = onCall(OPTS, (req) =>
  guard(() => saveParcel(db, actorOf(req), req.data?.parcel, typeof req.data?.id === 'string' ? req.data.id : undefined)));

export const deleteParcelFn = onCall(OPTS, (req) =>
  guard(() => deleteParcel(db, actorOf(req), String(req.data?.id ?? ''))));

export const finalizeInstallationFn = onCall(OPTS, (req) =>
  guard(() => finalizeInstallation(db, actorOf(req), req.data)));
