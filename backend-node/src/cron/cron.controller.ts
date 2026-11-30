import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../auth/decorators';
import { AppConfigService } from '../config/app-config.service';
import { AutoReorderService } from '../purchase/auto-reorder.service';
import { DailyUsageService } from '../forecast/daily-usage.service';

/**
 * The nightly jobs, triggered by Vercel Cron on serverless hosting where the
 * in-process timers never fire. Vercel sends `Authorization: Bearer
 * <CRON_SECRET>` when CRON_SECRET is configured, and that secret is the only
 * thing standing between the internet and the reorder job.
 */
@Controller('api/cron')
export class CronController {
  constructor(
    private readonly config: AppConfigService,
    private readonly dailyUsage: DailyUsageService,
    private readonly autoReorder: AutoReorderService,
  ) {}

  @Public()
  @Get('daily-usage')
  @HttpCode(200)
  async runDailyUsage(@Req() request: Request) {
    this.authorise(request);
    await this.dailyUsage.aggregateYesterday();
    return { ok: true };
  }

  @Public()
  @Get('auto-draft')
  @HttpCode(200)
  async autoDraft(@Req() request: Request) {
    this.authorise(request);
    return this.autoReorder.draftMissingOrders();
  }

  private authorise(request: Request): void {
    const expected = this.config.cronSecret;
    if (expected === '') {
      // No secret configured: the endpoint stays closed rather than open.
      throw new NotFoundException();
    }
    const header = request.headers.authorization ?? '';
    if (header !== `Bearer ${expected}`) {
      throw new ForbiddenException('Invalid cron secret');
    }
  }
}
