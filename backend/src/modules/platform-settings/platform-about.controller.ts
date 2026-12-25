import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AllowWhenLocked } from '../../common/decorators/subscription.decorator';
import { Public } from '../../common/decorators/roles.decorator';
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

  // Ochiq huquqiy sahifalar (/privacy, /data-deletion) — tizimga kirmagan
  // odamga ham (Meta tekshiruvchisi, Instagram'da yozgan mijoz). Faqat
  // aloqa uchun kerak uch maydon, qolgani (sotuv raqami, versiya) berilmaydi.
  @Get('contacts/public')
  @Public()
  @ApiOperation({ summary: 'Ochiq aloqa (maxfiylik sahifalari uchun)' })
  async getPublicContacts() {
    const a = await this.settings.getAboutView();
    return {
      contactEmail: a.contactEmail,
      contactTelegram: a.contactTelegram,
      supportPhone: a.supportPhone,
    };
  }

  // Kirish sahifasi va mijoz kabineti ham so'raydi — tokensiz, bitta bayroq.
  @Get('snow')
  @Public()
  @ApiOperation({ summary: "Bayram qori bugun yog'adimi" })
  async getSnow() {
    return { snowing: await this.settings.isSnowing() };
  }
}
