import { Body, Controller, Get, Put } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { UpdateSettingsRequest, type SettingsResponse } from './dto';
import { SettingsService } from './settings.service';

@Controller('api/settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  get(): Promise<SettingsResponse> {
    return this.settingsService.get();
  }

  // The approval threshold decides who has to sign off an order, so only the
  // owner changes it (hasRole('OWNER'), not hasAnyRole).
  @Put()
  @Roles('OWNER')
  update(@Body() request: UpdateSettingsRequest): Promise<SettingsResponse> {
    return this.settingsService.update(request);
  }
}
