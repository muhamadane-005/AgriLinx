import type { Transaction, Firestore } from 'firebase-admin/firestore';
import type { Actor } from './types';

export interface AuditEntry {
  action: string;
  target: { type: string; id: string };
  details?: Record<string, unknown>;
}

/** Journal d'audit : écrit uniquement côté serveur (les règles interdisent toute écriture client). */
export function writeAudit(tx: Transaction, db: Firestore, actor: Actor, entry: AuditEntry, now: string): void {
  tx.set(db.collection('auditLogs').doc(), {
    at: now, actorUid: actor.uid, actorRole: actor.role, ...entry, details: entry.details ?? {},
  });
}
