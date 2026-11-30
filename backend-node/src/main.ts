import { Logger } from '@nestjs/common';
import { createApp } from './app';
import { AppConfigService } from './config/app-config.service';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const config = app.get(AppConfigService);
  await app.listen(config.port, '0.0.0.0');
  new Logger('SmartStock').log(`Listening on http://0.0.0.0:${config.port}`);
}

void bootstrap();
