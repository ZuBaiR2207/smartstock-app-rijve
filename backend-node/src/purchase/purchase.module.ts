import { Module } from '@nestjs/common';
import { ForecastModule } from '../forecast/forecast.module';
import { StockModule } from '../stock/stock.module';
import { AutoReorderJob } from './auto-reorder.job';
import { AutoReorderService } from './auto-reorder.service';
import { PurchaseOrderController } from './purchase.controller';
import { PurchaseOrderService } from './purchase.service';

@Module({
  imports: [StockModule, ForecastModule],
  controllers: [PurchaseOrderController],
  providers: [PurchaseOrderService, AutoReorderService, AutoReorderJob],
  exports: [PurchaseOrderService, AutoReorderService],
})
export class PurchaseModule {}
