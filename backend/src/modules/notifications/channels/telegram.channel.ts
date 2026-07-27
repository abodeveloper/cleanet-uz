import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel } from '../../../common/enums';
import {
  ExternalChannel,
  OutboundMessage,
} from './notification-channel.interface';

// Telegram kanali. Korxona bot tokeni (TELEGRAM_BOT_TOKEN) orqali mijozga xabar yuboradi.
// Token sozlanmaguncha faqat log qilinadi.
@Injectable()
export class TelegramChannel implements ExternalChannel {
  readonly channel = NotificationChannel.TELEGRAM;
  private readonly logger = new Logger(TelegramChannel.name);

  constructor(private readonly config: ConfigService) {}

  async send(message: OutboundMessage): Promise<void> {
    const token = this.config.get<string>('TELEGRAM_BOT_TOKEN');
    if (!token) {
      this.logger.warn(
        `Telegram bot tokeni sozlanmagan — yuborilmadi. To: ${message.to} | ${message.text}`,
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
          body: JSON.stringify({ chat_id: message.to, text: message.text }),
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
