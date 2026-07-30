import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationChannel } from '../../../common/enums';
import { Company } from '../../../entities/company.entity';
import { companyHasCustomerBot } from '../../companies/company-telegram.util';
import { PlatformSettingsService } from '../../platform-settings/platform-settings.service';
import {
  ExternalChannel,
  OutboundMessage,
} from './notification-channel.interface';

/**
 * Telegram kanali.
 * - Xodim (meta.audience !== 'customer'): doim platforma boti
 * - Mijoz: korxona o‘z botini sozlagan bo‘lsa — shu token; aks holda platforma
 */
@Injectable()
export class TelegramChannel implements ExternalChannel {
  readonly channel = NotificationChannel.TELEGRAM;
  private readonly logger = new Logger(TelegramChannel.name);

  constructor(
    private readonly platform: PlatformSettingsService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  async send(message: OutboundMessage): Promise<void> {
    const audience = String(message.meta?.audience ?? '');
    const isCustomer = audience === 'customer';

    let token: string | null = null;
    if (isCustomer && message.companyId) {
      const company = await this.companyRepo.findOne({
        where: { id: message.companyId },
        select: [
          'id',
          'telegramBotToken',
          'telegramBotUsername',
        ],
      });
      if (companyHasCustomerBot(company)) {
        token = company!.telegramBotToken!.trim();
      }
    }

    if (!token) {
      token = (await this.platform.getTelegramConfig()).token;
    }

    if (!token) {
      this.logger.warn(
        `Telegram bot tokeni sozlanmagan — yuborilmadi. To: ${message.to}`,
      );
      return;
    }
    await this.dispatch(message, token);
  }

  private async dispatch(
    message: OutboundMessage,
    token: string,
  ): Promise<void> {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: message.to,
            text: message.text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        },
      );
      if (!res.ok) {
        this.logger.error(`Telegram xatolik: ${res.status}`);
      }
    } catch (err) {
      this.logger.error(`Telegram yuborishda xatolik: ${String(err)}`);
    }
  }
}
