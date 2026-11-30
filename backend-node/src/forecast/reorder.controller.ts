import { Controller, Get } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { ForecastService } from './forecast.service';

@Controller('api/reorder')
export class ReorderController {
  constructor(private readonly service: ForecastService) {}

  @Get()
  @Roles('OWNER', 'MANAGER')
  suggestions() {
    return this.service.suggestions();
  }

  // The item ledger shows a real reorder point for every item, not just the ones to order.
  @Get('overview')
  overview() {
    return this.service.overview();
  }
}
