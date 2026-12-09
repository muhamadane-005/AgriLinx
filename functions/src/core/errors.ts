export type DomainErrorCode =
  | 'not_found' | 'invalid' | 'forbidden' | 'conflict' | 'bad_state' | 'bad_activation';

/** Erreur métier : message technique lisible par l'équipe, code stable pour le frontend. */
export class DomainError extends Error {
  constructor(public code: DomainErrorCode, message: string) {
    super(message);
  }
}
