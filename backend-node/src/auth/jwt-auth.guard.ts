import {
  CanActivate,
  ExecutionContext,
  Injectable,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { DbService } from '../db/db.service';
import { UnauthorizedError } from '../common/errors';
import { IS_PUBLIC_KEY } from './decorators';
import type { AuthUser } from './password';

const AUTHENTICATION_REQUIRED = 'Authentication required';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
    private readonly db: DbService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = request.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedError(AUTHENTICATION_REQUIRED);
    }

    const token = header.slice('Bearer '.length).trim();
    let payload: { sub?: string };
    try {
      payload = await this.jwt.verifyAsync<{ sub?: string }>(token, {
        secret: this.config.jwtSecret,
        algorithms: ['HS256'],
        issuer: this.config.jwtIssuer,
      });
    } catch {
      // Expired, tampered or issued by someone else: same answer either way.
      throw new UnauthorizedError(AUTHENTICATION_REQUIRED);
    }

    const userId = Number(payload.sub);
    if (!Number.isInteger(userId)) {
      throw new UnauthorizedError(AUTHENTICATION_REQUIRED);
    }

    // A valid signature is not enough: the user must still exist and be active.
    const user = await this.db.db
      .selectFrom('users')
      .select(['id', 'name', 'email', 'role', 'active'])
      .where('id', '=', userId)
      .executeTakeFirst();

    if (!user || !user.active) {
      throw new UnauthorizedError(AUTHENTICATION_REQUIRED);
    }

    request.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<Request & { user: AuthUser }>();
    return request.user;
  },
);
