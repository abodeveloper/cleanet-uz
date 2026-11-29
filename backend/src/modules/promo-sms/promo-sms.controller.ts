import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsISO8601, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public, Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import type { PromoAudience } from './promo-sms-audience';
import { PROMO_SMS_TEXT_MAX } from './promo-sms-rules';
import { PromoSmsSenderService } from './promo-sms-sender.service';
import { PromoSmsService } from './promo-sms.service';

class PromoSmsCampaignDto {
  @IsOptional()
  @IsString()
  @MaxLength(PROMO_SMS_TEXT_MAX)
  text?: string;

  /** `{ kind, days? }` — server tozalaydi (`sanitizePromoAudience`). */
  @IsOptional()
  @IsObject()
  audience?: PromoAudience;
}

class PromoSmsScheduleDto {
  @IsOptional()
  @IsISO8601()
  sendAt?: string | null;
}

/** SMS xabarnoma — faqat rahbar (korxona nomidan ommaviy xabar, pul). */
@ApiTags('SMS xabarnoma')
@ApiBearerAuth()
@Controller('promo-sms')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class PromoSmsController {
  constructor(
    private readonly sms: PromoSmsService,
    private readonly sender: PromoSmsSenderService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'SMS yoqilganmi, balans, rozilar soni' })
  overview(@CurrentUser() user: AuthUser) {
    return this.sms.overview(user.companyId!);
  }

  @Get('audience')
  @ApiOperation({ summary: 'Kimga tanlovi bo‘yicha son va narx taxmini' })
  audience(
    @CurrentUser() user: AuthUser,
    @Query('kind') kind?: string,
    @Query('days') days?: string,
    @Query('parts') parts?: string,
  ) {
    return this.sms.audiencePreview(user.companyId!, { kind, days: Number(days) } as PromoAudience, Number(parts));
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.sms.list(user.companyId!);
  }

  @Post()
  @ApiOperation({ summary: 'Yangi xabarnoma (qoralama)' })
  create(@Body() dto: PromoSmsCampaignDto, @CurrentUser() user: AuthUser) {
    return this.sms.create(user.companyId!, user.userId, dto);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sms.view(user.companyId!, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Matn va kimga (matn o‘zgarsa moderatsiya qaytadan)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PromoSmsCampaignDto, @CurrentUser() user: AuthUser) {
    return this.sms.update(user.companyId!, id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sms.remove(user.companyId!, id);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Matnni Eskiz moderatsiyasiga yuborish' })
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sms.submit(user.companyId!, id);
  }

  @Post(':id/schedule')
  @ApiOperation({ summary: 'Yuborishni rejalashtirish (kechasi bo‘lsa — ertalab)' })
  async schedule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PromoSmsScheduleDto, @CurrentUser() user: AuthUser) {
    await this.sender.schedule(user.companyId!, id, dto.sendAt ? new Date(dto.sendAt) : null);
    return this.sms.view(user.companyId!, id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Rejalashtirilgan yuborishni bekor qilish' })
  async cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.sender.cancel(user.companyId!, id);
    return this.sms.view(user.companyId!, id);
  }
}

/**
 * Eskiz yetkazish holati (callback). Imzo yo'q — manzildagi maxfiy kalit
 * bilan; faqat holat yozadi, pulga tegmaydi.
 */
@ApiTags('SMS xabarnoma')
@Controller('sms/eskiz-callback')
export class EskizCallbackController {
  constructor(private readonly sender: PromoSmsSenderService) {}

  @Public()
  @Post(':token')
  @HttpCode(200)
  async callback(@Param('token') token: string, @Body() body: Record<string, unknown>) {
    const ok = await this.sender.applyCallback(token, body ?? {});
    if (!ok) throw new NotFoundException();
    return { ok: true };
  }
}
