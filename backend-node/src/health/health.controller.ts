import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/decorators';
import { DbService } from '../db/db.service';

@Controller()
export class HealthController {
  constructor(private readonly db: DbService) {}

  /**
   * Both paths are public and both stay: the Spring app answered
   * /actuator/health and the Render health check points at it.
   */
  @Public()
  @Get(['health', 'actuator/health', 'actuator/health/readiness'])
  async health(): Promise<{ status: string }> {
    try {
      await this.db.ping();
    } catch {
      throw new ServiceUnavailableException('DOWN');
    }
    return { status: 'UP' };
  }

  @Public()
  @Get('actuator/health/liveness')
  liveness(): { status: string } {
    return { status: 'UP' };
  }
}
