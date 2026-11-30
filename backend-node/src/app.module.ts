import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { CategoryModule } from './categories/category.module';
import { AppConfigModule } from './config/app-config.module';
import { DbModule } from './db/db.module';
import { ForecastModule } from './forecast/forecast.module';
import { HealthModule } from './health/health.module';
import { ItemModule } from './item/item.module';
import { PurchaseModule } from './purchase/purchase.module';
import { ReportModule } from './report/report.module';
import { SettingsModule } from './settings/settings.module';
import { StockModule } from './stock/stock.module';
import { SupplierModule } from './suppliers/supplier.module';
import { UserModule } from './users/user.module';
import { CronModule } from './cron/cron.module';

// The in-process timers only make sense on a long-lived server. On serverless
// hosting (Vercel) SCHEDULE_ENABLED=false turns them off and Vercel Cron
// triggers the same jobs through the /api/cron endpoints instead.
const scheduleEnabled =
  process.env.SCHEDULE_ENABLED?.trim().toLowerCase() !== 'false';

@Module({
  imports: [
    AppConfigModule,
    DbModule,
    ...(scheduleEnabled ? [ScheduleModule.forRoot()] : []),
    AuthModule,
    HealthModule,
    ItemModule,
    StockModule,
    CategoryModule,
    SupplierModule,
    SettingsModule,
    UserModule,
    ForecastModule,
    ReportModule,
    PurchaseModule,
    CronModule,
  ],
})
export class AppModule {}
