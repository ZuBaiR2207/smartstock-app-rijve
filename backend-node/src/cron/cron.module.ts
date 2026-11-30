import { Module } from '@nestjs/common';
import { AppConfigModule } from '../config/app-config.module';
import { ForecastModule } from '../forecast/forecast.module';
import { PurchaseModule } from '../purchase/purchase.module';
import { CronController } from './cron.controller';

@Module({
  imports: [AppConfigModule, ForecastModule, PurchaseModule],
  controllers: [CronController],
})
export class CronModule {}
