import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DailyUsageService } from './daily-usage.service';

@Injectable()
export class DailyUsageJob {
  constructor(private readonly service: DailyUsageService) {}

  // Just after midnight in Kuala Lumpur, so the whole service day is complete.
  @Cron('0 10 0 * * *', { timeZone: 'Asia/Kuala_Lumpur' })
  async run(): Promise<void> {
    await this.service.aggregateYesterday();
  }
}
