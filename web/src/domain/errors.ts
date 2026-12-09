export type DomainErrorCode = 'not_found' | 'invalid' | 'forbidden' | 'conflict' | 'bad_state' | 'bad_activation';

export class DomainError extends Error {
  constructor(public code: DomainErrorCode, message: string) {
    super(message);
  }
}
