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

@Module({
  imports: [
    AppConfigModule,
    DbModule,
    ScheduleModule.forRoot(),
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
  ],
})
export class AppModule {}
