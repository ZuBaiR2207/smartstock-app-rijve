import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

interface RequestContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

/**
 * Echoes a caller-supplied X-Request-Id or mints one, and exposes it on the
 * response so the UI can quote it when reporting a failure. Matches the
 * Spring RequestIdFilter, including the header name.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.header('x-request-id')?.trim();
  const requestId = supplied && supplied.length > 0 && supplied.length <= 100 ? supplied : randomUUID();
  res.setHeader('X-Request-Id', requestId);
  storage.run({ requestId }, next);
}
