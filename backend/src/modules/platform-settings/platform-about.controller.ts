import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AllowWhenLocked } from '../../common/decorators/subscription.decorator';
import { PlatformSettingsService } from './platform-settings.service';

@ApiTags('Platforma')
@ApiBearerAuth()
@Controller('platform')
export class PlatformAboutController {
  constructor(private readonly settings: PlatformSettingsService) {}

  // Bloklangan korxona ham ko'rishi shart — bu yerda to'lov aloqalari turadi.
  @Get('about')
  @AllowWhenLocked()
  @ApiOperation({ summary: 'Platforma aloqa ma\'lumotlari (/platform sahifasi)' })
  getAbout() {
    return this.settings.getAboutView();
  }
}
