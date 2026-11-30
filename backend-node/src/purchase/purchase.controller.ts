import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { CurrentUser } from '../auth/jwt-auth.guard';
import type { AuthUser } from '../auth/password';
import { BusinessError } from '../common/errors';
import type { PurchaseOrderStatus } from '../db/database';
import { PURCHASE_ORDER_STATUSES } from './status';
import { AutoReorderService } from './auto-reorder.service';
import {
  CreatePurchaseOrderRequest,
  FromSuggestionsRequest,
  ReceiveRequest,
} from './dto';
import { PurchaseOrderService } from './purchase.service';

function statusParam(raw: string | undefined): PurchaseOrderStatus | null {
  if (raw === undefined || raw.trim() === '') return null;
  if (!PURCHASE_ORDER_STATUSES.includes(raw as PurchaseOrderStatus)) {
    throw new BusinessError(
      "Failed to convert value of type 'java.lang.String' to required type 'PurchaseOrderStatus'",
    );
  }
  return raw as PurchaseOrderStatus;
}

@Controller('api/purchase-orders')
export class PurchaseOrderController {
  constructor(
    private readonly service: PurchaseOrderService,
    private readonly autoReorder: AutoReorderService,
  ) {}

  @Get()
  list(@Query('status') statusRaw?: string) {
    return this.service.list(statusParam(statusRaw));
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.get(id);
  }

  /** R17 audit trail: every status change with the person who made it. */
  @Get(':id/history')
  history(@Param('id', ParseIntPipe) id: number) {
    return this.service.history(id);
  }

  @Post()
  @Roles('OWNER', 'MANAGER')
  @HttpCode(201)
  create(
    @Body() request: CreatePurchaseOrderRequest,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(request, user);
  }

  @Post('from-suggestions')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(201)
  createFromSuggestions(
    @Body() request: FromSuggestionsRequest,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createFromSuggestions(request, user);
  }

  /** Runs the same drafting the nightly job does, for anyone who does not want to wait. */
  @Post('auto-draft')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(200)
  autoDraft() {
    return this.autoReorder.draftMissingOrders();
  }

  @Post(':id/submit')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(200)
  submit(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.service.submit(id, user);
  }

  @Post(':id/approve')
  @Roles('OWNER')
  @HttpCode(200)
  approve(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.service.approve(id, user);
  }

  @Post(':id/reject')
  @Roles('OWNER')
  @HttpCode(200)
  reject(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.service.reject(id, user);
  }

  @Post(':id/send')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(200)
  send(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.service.send(id, user);
  }

  @Post(':id/cancel')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(200)
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.service.cancel(id, user);
  }

  @Post(':id/receive')
  @HttpCode(200)
  receive(
    @Param('id', ParseIntPipe) id: number,
    @Body() request: ReceiveRequest,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.receive(id, request, user);
  }
}
