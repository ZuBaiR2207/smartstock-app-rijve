import { Module } from '@nestjs/common';
import { ForecastModule } from '../forecast/forecast.module';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';

@Module({
  imports: [ForecastModule],
  controllers: [ReportController],
  providers: [ReportService],
})
export class ReportModule {}
