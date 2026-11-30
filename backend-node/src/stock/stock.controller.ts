import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { CurrentUser } from '../auth/jwt-auth.guard';
import type { AuthUser } from '../auth/password';
import { BusinessError } from '../common/errors';
import type { StockMovementType } from '../db/database';
import { CreateStockMovementRequest, StockCountRequest } from './dto';
import { StockService } from './stock.service';

const MAX_LIMIT = 200;
const TYPES: StockMovementType[] = ['IN', 'USAGE', 'WASTE', 'ADJUST'];

function parseBooleanParam(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  switch (raw.toLowerCase()) {
    case 'true':
    case 'on':
    case 'yes':
    case '1':
      return true;
    case 'false':
    case 'off':
    case 'no':
    case '0':
      return false;
    default:
      throw new BusinessError(
        "Failed to convert value of type 'java.lang.String' to required type 'boolean'",
      );
  }
}

function parseIntParam(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  if (!/^[+-]?\d+$/.test(raw.trim())) {
    throw new BusinessError(
      "Failed to convert value of type 'java.lang.String' to required type 'long'",
    );
  }
  return Number.parseInt(raw, 10);
}

function parseType(raw: string | undefined): StockMovementType | null {
  if (raw === undefined) return null;
  if (!TYPES.includes(raw as StockMovementType)) {
    throw new BusinessError(
      "Failed to convert value of type 'java.lang.String' to required type 'StockMovementType'",
    );
  }
  return raw as StockMovementType;
}

@Controller('api')
export class StockController {
  constructor(private readonly service: StockService) {}

  // Staff record usage, waste and deliveries; the movement itself carries who did it.
  @Post('stock-movements')
  @HttpCode(201)
  record(@Body() request: CreateStockMovementRequest, @CurrentUser() user: AuthUser) {
    return this.service.record(request, user);
  }

  @Get('stock-movements')
  history(
    @Query('itemId') itemIdRaw?: string,
    @Query('type') typeRaw?: string,
    @Query('mine') mineRaw?: string,
    @Query('limit') limitRaw?: string,
    @CurrentUser() user?: AuthUser,
  ) {
    const mine = parseBooleanParam(mineRaw, false);
    const limit = Math.min(Math.max(parseIntParam(limitRaw) ?? 50, 1), MAX_LIMIT);
    return this.service.history(
      parseIntParam(itemIdRaw),
      parseType(typeRaw),
      mine ? (user as AuthUser).id : null,
      limit,
    );
  }

  // R5/R11: only a manager or owner counts stock, and the count always needs a reason.
  @Post('stock-counts')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(201)
  count(@Body() request: StockCountRequest, @CurrentUser() user: AuthUser) {
    return this.service.recordCount(request, user);
  }
}
