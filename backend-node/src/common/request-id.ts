import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

interface RequestContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

// An inbound id is trusted for tracing only if it is short and boring,
// exactly like RequestIdFilter.SAFE_ID.
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

/**
 * Echoes a caller-supplied X-Request-Id or mints one, and exposes it on the
 * response so the UI can quote it when reporting a failure. Matches the
 * Spring RequestIdFilter, including the header name and the dashless UUID.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.header('x-request-id')?.trim();
  const requestId = supplied !== undefined && SAFE_ID.test(supplied)
    ? supplied
    : randomUUID().replace(/-/g, '');
  res.setHeader('X-Request-Id', requestId);
  storage.run({ requestId }, next);
}
