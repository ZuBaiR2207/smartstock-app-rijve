import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { ForecastEvaluationService } from '../forecast/forecast-evaluation.service';
import { ReportService } from './report.service';

/** `?from=` with no value means "not supplied", exactly like Spring. */
function dateParam(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const value = raw.trim();
  return value === '' ? null : value;
}

@Controller('api/reports')
export class ReportController {
  constructor(
    private readonly reports: ReportService,
    private readonly evaluation: ForecastEvaluationService,
  ) {}

  // The whole team sees the day's numbers; nothing here is restricted.
  @Get('summary')
  summary() {
    return this.reports.summary();
  }

  @Get('waste')
  waste(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.waste(dateParam(from), dateParam(to));
  }

  @Get('expiring')
  expiring() {
    return this.reports.expiring();
  }

  @Get('forecast-evaluation')
  latestEvaluation() {
    return this.evaluation.latest();
  }

  @Post('forecast-evaluation')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(200)
  evaluate() {
    return this.evaluation.evaluate();
  }
}
