import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CategoryModule } from './categories/category.module';
import { AppConfigModule } from './config/app-config.module';
import { DbModule } from './db/db.module';
import { HealthModule } from './health/health.module';
import { ItemModule } from './item/item.module';
import { SettingsModule } from './settings/settings.module';
import { StockModule } from './stock/stock.module';
import { SupplierModule } from './suppliers/supplier.module';

@Module({
  imports: [
    AppConfigModule,
    DbModule,
    AuthModule,
    HealthModule,
    ItemModule,
    StockModule,
    CategoryModule,
    SupplierModule,
    SettingsModule,
  ],
})
export class AppModule {}
