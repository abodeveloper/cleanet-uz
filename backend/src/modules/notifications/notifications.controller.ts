import {
  Body,
  Controller,
  Get,
  MessageEvent,
  Param,
  Patch,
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
import { UpdateNotificationSettingsDto } from './dto/notification-settings.dto';
import { NotificationsService } from './notifications.service';
import { NotificationSettingsService } from './notification-settings.service';
import { NotificationStreamService } from './notification-stream.service';

@ApiTags('Bildirishnomalar')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly settings: NotificationSettingsService,
    private readonly stream: NotificationStreamService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Bildirishnomalar ro'yxati (kursorli)" })
  list(@Query() query: NotificationsQueryDto, @CurrentUser() user: AuthUser) {
    return this.notifications.list(user.companyId!, user.userId, {
      limit: query.limit ?? 20,
      cursor: query.cursor,
      unreadOnly: query.unreadOnly === 'true',
    });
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
  @Sse('stream')
  @ApiOperation({ summary: 'Real vaqt bildirishnoma oqimi (SSE)' })
  streamNotifications(@CurrentUser() user: AuthUser): Observable<MessageEvent> {
    return this.stream.subscribe(user.userId);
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
}
