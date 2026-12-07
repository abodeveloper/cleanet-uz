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
import {
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { Public, Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import type { PromoAudience } from './promo-sms-audience';
import { PROMO_SMS_TEXT_MAX } from './promo-sms-rules';
import { PromoSmsSenderService } from './promo-sms-sender.service';
import { PromoSmsService } from './promo-sms.service';

class PromoSmsTemplateDto {
  @IsString()
  @MaxLength(PROMO_SMS_TEXT_MAX)
  text: string;

  /**
   * E'tiborsiz (2026-12-02): moderatorga izoh yo'q — matn to'liq, o'zgaruvchan
   * qismsiz. Maydon faqat deploy paytida ochiq qolgan eski sahifa 400
   * olmasligi uchun qabul qilinadi (`forbidNonWhitelisted`).
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

class PromoSmsCampaignDto {
  @IsUUID()
  templateId: string;

  /** `{ kind, days? }` — server tozalaydi (`sanitizePromoAudience`). */
  @IsOptional()
  @IsObject()
  audience?: PromoAudience;

  /** Bo'sh — hozir; kechasi bo'lsa ertalabga suriladi. */
  @IsOptional()
  @IsISO8601()
  sendAt?: string | null;
}

/**
 * SMS xabarnoma — korxona nomidan ommaviy xabar va SMS balansidan pul.
 * `PROMO_SMS_SEND` (default faqat rahbar; menejerga «Menejer huquqlari» dan).
 * `@Roles` — rol chegarasi (boshqa rolga sozlama ham bera olmaydi), amal
 * guardi — rahbar shu menejerga bergani. Qoidalarni qabul qilish — faqat
 * rahbar (`acceptRules`).
 */
@ApiTags('SMS xabarnoma')
@ApiBearerAuth()
@Controller('promo-sms')
@UseGuards(RolesGuard, ActionPermissionGuard)
@Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
@RequiresAction(COMPANY_ACTIONS.PROMO_SMS_SEND)
export class PromoSmsController {
  constructor(private readonly sms: PromoSmsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'SMS yoqilganmi, balans, rozilar soni' })
  overview(@CurrentUser() user: AuthUser) {
    return this.sms.ownerOverview(user.companyId!);
  }

  @Post('rules/accept')
  // Korxona majburiyati — imzo faqat rahbarniki (menejer huquqi bunga yetmaydi).
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rahbar SMS xabarnoma qoidalarini qabul qildi' })
  acceptRules(@CurrentUser() user: AuthUser) {
    return this.sms.acceptRules(user.companyId!, user.userId);
  }

  @Get('audience')
  @ApiOperation({ summary: 'Kimga tanlovi bo‘yicha son va narx taxmini' })
  audience(
    @CurrentUser() user: AuthUser,
    @Query('kind') kind?: string,
    @Query('days') days?: string,
    @Query('parts') parts?: string,
    @Query('exclude') exclude?: string,
  ) {
    return this.sms.audiencePreview(
      user.companyId!,
      { kind, days: Number(days), exclude } as unknown as PromoAudience,
      Number(parts),
    );
  }

  @Get('audience/counts')
  @ApiOperation({ summary: 'Har «Kimga» guruhida nechta oluvchi' })
  audienceCounts(@CurrentUser() user: AuthUser, @Query('days') days?: string) {
    return this.sms.audienceCounts(user.companyId!, Number(days));
  }

  @Get('audience/people')
  @ApiOperation({ summary: 'Kimga tanlovidagi odamlar (son bilan bir shart)' })
  audiencePeople(
    @CurrentUser() user: AuthUser,
    @Query('kind') kind?: string,
    @Query('days') days?: string,
    @Query('q') q?: string,
  ) {
    return this.sms.audiencePeople(
      user.companyId!,
      { kind, days: Number(days) } as PromoAudience,
      q ?? '',
    );
  }

  // ── Matnlar ─────────────────────────────────────────────────────────

  @Get('templates')
  listTemplates(@CurrentUser() user: AuthUser) {
    return this.sms.listTemplates(user.companyId!);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Yangi matn — darhol Eskiz moderatsiyasiga' })
  createTemplate(
    @Body() dto: PromoSmsTemplateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sms.createTemplate(user.companyId!, user.userId, dto.text);
  }

  @Patch('templates/:id')
  @ApiOperation({ summary: 'Rad etilgan matnni tuzatib qayta yuborish' })
  updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PromoSmsTemplateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sms.updateTemplate(user.companyId!, id, dto.text);
  }

  @Post('templates/:id/submit')
  @ApiOperation({ summary: 'Matnni qayta moderatsiyaga yuborish' })
  resubmitTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sms.resubmitTemplate(user.companyId!, id);
  }

  @Delete('templates/:id')
  removeTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sms.removeTemplate(user.companyId!, id);
  }

  // ── Tarqatmalar ─────────────────────────────────────────────────────

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.sms.listCampaigns(user.companyId!);
  }

  @Post()
  @ApiOperation({
    summary: 'Yangi SMS jo‘natma — tasdiqlangan matn, kimga, qachon',
  })
  create(@Body() dto: PromoSmsCampaignDto, @CurrentUser() user: AuthUser) {
    return this.sms.createCampaign(user.companyId!, user.userId, {
      templateId: dto.templateId,
      audience: dto.audience,
      sendAt: dto.sendAt ? new Date(dto.sendAt) : null,
    });
  }

  @Get(':id/recipients')
  @ApiOperation({
    summary: 'SMS jo‘natma oluvchilari: kimga yetdi, kimga yo‘q',
  })
  recipients(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Query('group') group?: string,
    @Query('q') q?: string,
    @Query('offset') offset?: string,
  ) {
    return this.sms.campaignRecipients(
      user.companyId!,
      id,
      group,
      q ?? '',
      Number(offset ?? 0),
    );
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sms.viewCampaign(user.companyId!, id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Rejadagi SMS jo‘natmani bekor qilish' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sms.cancelCampaign(user.companyId!, id);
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
  async callback(
    @Param('token') token: string,
    @Body() body: Record<string, unknown>,
  ) {
    const ok = await this.sender.applyCallback(token, body ?? {});
    if (!ok) throw new NotFoundException();
    return { ok: true };
  }
}
