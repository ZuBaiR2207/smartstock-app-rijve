/**
 * Error types that carry an HTTP status. Controllers and services throw these;
 * one filter turns them into the JSON body the React app already renders.
 */

export class BusinessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BusinessError';
  }
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class UnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class AccountLockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccountLockedError';
  }
}

export class ValidationFailedError extends Error {
  constructor(readonly fields: Record<string, string>) {
    super('Validation failed');
    this.name = 'ValidationFailedError';
  }
}
