import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { currentRequestId } from './request-id';
import {
  AccountLockedError,
  BusinessError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationFailedError,
} from './errors';

const ERROR_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  423: 'Locked',
  500: 'Internal Server Error',
};

interface ErrorBody {
  status: number;
  error: string;
  message: string;
  path: string;
  timestamp: string;
  requestId?: string;
  fields?: Record<string, string>;
}

/**
 * One place that produces the error envelope the frontend already reads:
 * { status, error, message, path, timestamp, requestId?, fields? }.
 * Never an HTML error page, never a leaked stack trace.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const mapped = this.map(exception, request);

    if (mapped.status >= 500) {
      this.logger.error(
        `Unhandled error on ${request.method} ${request.originalUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(mapped.status).json(mapped);
  }

  private map(exception: unknown, request: Request): ErrorBody {
    const base = (status: number, message: string, fields?: Record<string, string>): ErrorBody => {
      const requestId = currentRequestId();
      const body: ErrorBody = {
        status,
        error: ERROR_TEXT[status] ?? 'Error',
        message,
        path: request.path,
        timestamp: new Date().toISOString(),
      };
      if (requestId !== undefined) {
        body.requestId = requestId;
      }
      if (fields !== undefined) {
        body.fields = fields;
      }
      return body;
    };

    if (exception instanceof ValidationFailedError) {
      return base(400, exception.message, exception.fields);
    }
    if (exception instanceof BusinessError) {
      return base(400, exception.message);
    }
    if (exception instanceof ConflictError) {
      return base(409, exception.message);
    }
    if (exception instanceof NotFoundError) {
      return base(404, exception.message);
    }
    if (exception instanceof UnauthorizedError) {
      return base(401, exception.message);
    }
    if (exception instanceof AccountLockedError) {
      return base(423, exception.message);
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      let message = exception.message;
      if (typeof payload === 'string') {
        message = payload;
      } else if (payload && typeof payload === 'object') {
        const candidate = (payload as { message?: unknown }).message;
        if (Array.isArray(candidate)) {
          message = candidate.join(', ');
        } else if (typeof candidate === 'string') {
          message = candidate;
        }
      }
      // Missing/invalid credentials always read the same way the Spring entry
      // point wrote them, whatever the guard's internal reason was.
      if (status === 401) {
        message = 'Authentication required';
      }
      if (status === 403 && message === 'Forbidden resource') {
        message = 'You do not have permission to access this resource';
      }
      return base(status, message);
    }

    return base(500, 'An unexpected error occurred');
  }
}
