import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  MessageEvent,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { NotificationsQueryDto } from './dto/notifications-query.dto';
import {
  UpdateMyNotificationPreferencesDto,
  UpdateNotificationSettingsDto,
} from './dto/notification-settings.dto';
import {
  RegisterPushTokenDto,
  UnregisterPushTokenDto,
} from './dto/push-token.dto';
import { PushChannel } from './channels/push.channel';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { UpdateCustomerSmsDto } from './dto/customer-sms.dto';
import { NotificationsService } from './notifications.service';
import { NotificationSettingsService } from './notification-settings.service';
import { NotificationPreferencesService } from './notification-preferences.service';
import { OPS_STREAM_ROLES } from '../../common/events/ops-stream.event';
import { RealtimeStreamService } from '../../common/services/realtime-stream.service';
import { UserPresenceService } from '../../common/services/user-presence.service';

@ApiTags('Bildirishnomalar')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly settings: NotificationSettingsService,
    private readonly preferences: NotificationPreferencesService,
    private readonly stream: RealtimeStreamService,
    private readonly presence: UserPresenceService,
    private readonly push: PushChannel,
    private readonly customerSms: CustomerSmsService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Bildirishnomalar ro'yxati (kursorli)" })
  list(@Query() query: NotificationsQueryDto, @CurrentUser() user: AuthUser) {
    return this.notifications.list(user.companyId!, user.userId, {
      limit: query.limit ?? 20,
      cursor: query.cursor,
      unreadOnly: query.unreadOnly === 'true',
      tab: query.tab,
    });
  }

  /**
   * Mobil qurilmani ro'yxatdan o'tkazish. Ilova har kirganda chaqiradi —
   * shu bilan `last_seen_at` yangilanadi va eskirgan qurilmalar tozalanadi.
   */
  @Post('push-token')
  @HttpCode(204)
  @ApiOperation({ summary: "Mobil qurilma push tokenini ro'yxatdan o'tkazish" })
  async registerPushToken(
    @Body() dto: RegisterPushTokenDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.push.register(
      user.companyId!,
      user.userId,
      dto.token,
      dto.platform,
      user.sid ?? null,
    );
  }

  /** Chiqishda — shu telefonga boshqa xodimning xabari bormasin. */
  @Delete('push-token')
  @HttpCode(204)
  @ApiOperation({ summary: "Qurilma push tokenini o'chirish" })
  async unregisterPushToken(
    @Body() dto: UnregisterPushTokenDto,
  ): Promise<void> {
    await this.push.unregister(dto.token);
  }

  @Get('unread-count')
  @ApiOperation({ summary: "O'qilmagan bildirishnomalar soni" })
  async unreadCount(@CurrentUser() user: AuthUser) {
    return {
      unreadCount: await this.notifications.unreadCount(
        user.companyId!,
        user.userId,
      ),
    };
  }

  // Real vaqt oqim (SSE). EventSource header yubora olmagani uchun token query orqali beriladi.
  //
  // Ulanish ikkita kanalni tinglaydi:
  //  - shaxsiy — bildirishnoma va o'qilmaganlar soni;
  //  - korxona — operatsiya doskalari uchun «nimadir o'zgardi» signali.
  // Korxona kanali faqat operatsiya sahifalari bor rollarga ochiladi; payloadida
  // ma'lumot emas, faqat topic bo'lgani uchun u orqali hech narsa oqmaydi.
  @Sse('stream')
  @ApiOperation({ summary: 'Real vaqt oqimi (SSE): bildirishnoma + operatsiya' })
  streamNotifications(@CurrentUser() user: AuthUser): Observable<MessageEvent> {
    this.presence.touch(user.userId);
    const channels = [
      RealtimeStreamService.userChannel(user.userId),
      // Sessiya yopilsa shu ulanish uziladi (`SessionsService.close`).
      user.sid
        ? RealtimeStreamService.sessionChannel(user.sid)
        : RealtimeStreamService.legacySessionChannel(user.userId),
    ];
    if (user.companyId && OPS_STREAM_ROLES.includes(user.role)) {
      channels.push(RealtimeStreamService.companyChannel(user.companyId));
    }
    return this.stream.subscribe(channels);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: "Bitta bildirishnomani o'qilgan deb belgilash" })
  markRead(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.notifications.markRead(user.companyId!, user.userId, id);
  }

  @Patch('read-all')
  @ApiOperation({ summary: "Barchasini o'qilgan deb belgilash" })
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllRead(user.companyId!, user.userId);
  }

  // ---- Shaxsiy sozlama (har kim o'zi uchun) ----

  @Get('my-preferences')
  @ApiOperation({ summary: 'Mening bildirishnomalarim (kuzatuv xabarlari)' })
  getMyPreferences(@CurrentUser() user: AuthUser) {
    return this.preferences.getMine(user.companyId!, user.userId);
  }

  @Put('my-preferences')
  @ApiOperation({ summary: 'Mening bildirishnomalarimni yangilash' })
  updateMyPreferences(
    @Body() dto: UpdateMyNotificationPreferencesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.preferences.updateMine(
      user.companyId!,
      user.userId,
      dto.preferences,
    );
  }

  // ---- Korxona sozlamalari (faqat admin) ----

  @Get('settings')
  @UseGuards(RolesGuard)
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Korxona bildirishnoma sozlamalari' })
  getSettings(@CurrentUser() user: AuthUser) {
    return this.settings.getResolved(user.companyId!);
  }

  @Put('settings')
  @UseGuards(RolesGuard)
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Bildirishnoma sozlamalarini yangilash' })
  updateSettings(
    @Body() dto: UpdateNotificationSettingsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.settings.update(user.companyId!, dto.preferences);
  }

  // Telegramsiz mijozga SMS — korxona o'chirgichi va shu oy sarfi.
  @Get('settings/sms')
  @UseGuards(RolesGuard)
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijozga SMS: holat va oylik sarf' })
  getCustomerSms(@CurrentUser() user: AuthUser) {
    return this.customerSms.overview(user.companyId!);
  }

  @Put('settings/sms')
  @UseGuards(RolesGuard)
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijozga SMS: yoqish/o‘chirish va SMS guruhlari' })
  async updateCustomerSms(
    @Body() dto: UpdateCustomerSmsDto,
    @CurrentUser() user: AuthUser,
  ) {
    const companyId = user.companyId!;
    if (dto.groups !== undefined) {
      await this.customerSms.setGroups(companyId, dto.groups);
    }
    if (dto.smsName !== undefined) {
      await this.customerSms.setSmsName(companyId, dto.smsName || null);
    }
    if (dto.alsoTelegram !== undefined) {
      await this.customerSms.setAlsoTelegram(companyId, dto.alsoTelegram);
    }
    if (dto.enabled !== undefined) {
      return this.customerSms.setEnabled(companyId, dto.enabled);
    }
    return this.customerSms.overview(companyId);
  }
}
