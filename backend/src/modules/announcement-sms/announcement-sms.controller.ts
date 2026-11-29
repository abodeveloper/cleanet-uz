import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public, Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { PROMO_SMS_TEXT_MAX } from './announcement-sms-rules';
import { AnnouncementSmsSenderService } from './announcement-sms-sender.service';
import { AnnouncementSmsService } from './announcement-sms.service';

class AnnouncementSmsTextDto {
  @IsString()
  @MaxLength(PROMO_SMS_TEXT_MAX)
  text: string;
}

/** E'lonning SMS kanali — faqat rahbar (e'lonlar kabi). */
class AnnouncementSmsScheduleDto {
  @IsOptional()
  @IsISO8601()
  sendAt?: string | null;
}

@ApiTags('E‘lonlar — SMS')
@ApiBearerAuth()
@Controller('announcements/:id/sms')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class AnnouncementSmsController {
  constructor(
    private readonly sms: AnnouncementSmsService,
    private readonly sender: AnnouncementSmsSenderService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'SMS matni, moderatsiya, oluvchilar va narx taxmini' })
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sms.view(user.companyId!, id);
  }

  @Put()
  @ApiOperation({ summary: 'SMS matnini saqlash (moderatsiya qayta boshlanadi)' })
  setText(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnnouncementSmsTextDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sms.setText(user.companyId!, id, dto.text);
  }

  @Post('submit')
  @ApiOperation({ summary: 'Matnni Eskiz moderatsiyasiga yuborish' })
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sms.submit(user.companyId!, id);
  }

  @Post('schedule')
  @ApiOperation({ summary: 'SMS yuborishni rejalashtirish (kechasi bo‘lsa — ertalab)' })
  async schedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnnouncementSmsScheduleDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.sender.schedule(user.companyId!, id, dto.sendAt ? new Date(dto.sendAt) : null);
    return this.sms.view(user.companyId!, id);
  }

  @Post('cancel')
  @ApiOperation({ summary: 'Rejalashtirilgan SMS yuborishni bekor qilish' })
  async cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.sender.cancel(user.companyId!, id);
    return this.sms.view(user.companyId!, id);
  }
}

/**
 * Eskiz yetkazish holati (callback). Imzo yo'q — manzildagi maxfiy kalit
 * bilan; faqat holat yozadi, pulga tegmaydi.
 */
@ApiTags('E‘lonlar — SMS')
@Controller('sms/eskiz-callback')
export class EskizCallbackController {
  constructor(private readonly sender: AnnouncementSmsSenderService) {}

  @Public()
  @Post(':token')
  @HttpCode(200)
  async callback(@Param('token') token: string, @Body() body: Record<string, unknown>) {
    const ok = await this.sender.applyCallback(token, body ?? {});
    if (!ok) throw new NotFoundException();
    return { ok: true };
  }
}
