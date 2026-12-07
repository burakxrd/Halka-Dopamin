// Domain hatalari: HTTP'den bagimsiz. Sunum katmani bunlari durum kodlarina cevirir.
export class DomainError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const ValidationError = (message) => new DomainError('VALIDATION', message);
export const ConflictError = (message) => new DomainError('CONFLICT', message);
export const UnauthorizedError = (message) => new DomainError('UNAUTHORIZED', message);
export const NotFoundError = (message) => new DomainError('NOT_FOUND', message);
export const TooManyRequestsError = (message) => new DomainError('TOO_MANY', message);
