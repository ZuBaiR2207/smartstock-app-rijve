import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppConfigService } from '../config/app-config.service';
import { AutoReorderService } from './auto-reorder.service';

@Injectable()
export class AutoReorderJob {
  private readonly logger = new Logger(AutoReorderJob.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly service: AutoReorderService,
  ) {}

  // Runs after the 00:10 usage roll-up, so the forecasts use yesterday's numbers.
  @Cron('0 30 0 * * *', { timeZone: 'Asia/Kuala_Lumpur' })
  async run(): Promise<void> {
    if (!this.config.autoDraftEnabled) {
      this.logger.debug('Automatic ordering is switched off');
      return;
    }
    try {
      const result = await this.service.draftMissingOrders();
      this.logger.log(
        `Automatic ordering drafted ${result.drafted.length} purchase order(s) and skipped ${result.skipped.length} item(s)`,
      );
      for (const order of result.drafted) {
        this.logger.log(`Drafted ${order.poNumber} for ${order.supplierName}`);
      }
    } catch (error) {
      // A failed night must not stop the app; the next run tries again.
      this.logger.warn(
        `Automatic ordering did not run: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
