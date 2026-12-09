import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Activation d'un drone. Un simple identifiant inscrit dans un fichier ne prouve rien : à l'enregistrement,
 * le serveur génère un secret aléatoire de 256 bits, n'en conserve que l'empreinte SHA-256 (collection
 * `droneSecrets`, inaccessible aux clients), et affiche le secret UNE seule fois pour qu'il soit
 * provisionné sur le drone (étiquette/QR de la boîte). L'association exige de présenter ce secret.
 * Limite : l'authentification des échanges du drone lui-même (signature des missions) sera définie
 * avec le matériel réel en phase 5.
 */
const PREFIX = 'AGLK-';

export function generateActivationSecret(): string {
  return PREFIX + randomBytes(32).toString('hex');
}

export function hashSecret(secret: string): string {
  return createHash('sha256').update(secret.trim(), 'utf8').digest('hex');
}

export function fingerprintOf(hash: string): string {
  return hash.slice(0, 8);
}

export function verifySecret(secret: string, expectedHash: string): boolean {
  const a = Buffer.from(hashSecret(secret), 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
