import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { DailyUsageJob } from './daily-usage.job';
import { DailyUsageService } from './daily-usage.service';
import { ForecastEvaluationService } from './forecast-evaluation.service';
import { ForecastService } from './forecast.service';
import { ReorderController } from './reorder.controller';

@Module({
  imports: [SettingsModule],
  controllers: [ReorderController],
  providers: [
    ForecastService,
    DailyUsageService,
    DailyUsageJob,
    ForecastEvaluationService,
  ],
  exports: [ForecastService, DailyUsageService, ForecastEvaluationService],
})
export class ForecastModule {}
