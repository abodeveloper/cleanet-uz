import { Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';
import { BadRequestException } from '@nestjs/common';
import { TelegramApiService } from './telegram-api.service';
import { TelegramBotService } from './telegram-bot.service';
import { COPY } from './telegram-copy';

@ApiTags('Platforma Telegram')
@ApiBearerAuth()
@Controller('platform/telegram')
export class PlatformTelegramController {
  constructor(
    private readonly api: TelegramApiService,
    private readonly bot: TelegramBotService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  @Get('status')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Bot va webhook holati' })
  async status() {
    const token = await this.api.getToken();
    const username = await this.api.getBotUsername();
    const secret = await this.api.getWebhookSecret();
    const me = token ? await this.api.getMe() : null;
    const webhook = token ? await this.api.getWebhookInfo() : null;

    return {
      tokenConfigured: Boolean(token),
      botUsername: username,
      webhookSecretConfigured: Boolean(secret),
      bot: me,
      webhook: webhook
        ? {
            url: webhook.url ?? null,
            pendingUpdateCount: webhook.pending_update_count ?? 0,
            lastErrorDate: webhook.last_error_date
              ? new Date(Number(webhook.last_error_date) * 1000).toISOString()
              : null,
            lastErrorMessage: webhook.last_error_message ?? null,
            hasCustomCertificate: webhook.has_custom_certificate ?? false,
          }
        : null,
    };
  }

  @Post('sync-commands')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Bot menyu buyruqlarini sinxronlash' })
  async syncCommands() {
    const ok = await this.bot.syncBotCommands();
    if (!ok) {
      throw new BadRequestException(
        'Buyruqlarni yozib bo‘lmadi. Tokenni tekshiring.',
      );
    }
    return { success: true, message: 'Bot buyruqlari yangilandi' };
  }

  @Post('test')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Joriy super adminga test xabar' })
  async test(@CurrentUser() auth: AuthUser) {
    const user = await this.userRepo.findOne({ where: { id: auth.userId } });
    if (!user?.telegramChatId) {
      throw new BadRequestException(
        'Avval Sozlamalar → Profil orqali Telegramni bog‘lang.',
      );
    }
    await this.bot.sendToChat(user.telegramChatId, COPY.testMessage());
    return { success: true, message: 'Test xabar yuborildi' };
  }
}
