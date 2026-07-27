import { Inject, Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '../../../common/enums';
import {
  EXTERNAL_CHANNELS,
  ExternalChannel,
  OutboundMessage,
} from './notification-channel.interface';

// Tashqi xabarlarni to'g'ri kanalga yo'naltiradi. Kanal xatoligi asosiy oqimni buzmasligi kerak.
@Injectable()
export class NotificationDispatcher {
  private readonly logger = new Logger(NotificationDispatcher.name);
  private readonly registry = new Map<NotificationChannel, ExternalChannel>();

  constructor(@Inject(EXTERNAL_CHANNELS) channels: ExternalChannel[]) {
    for (const channel of channels) {
      this.registry.set(channel.channel, channel);
    }
  }

  async dispatch(message: OutboundMessage): Promise<void> {
    const handler = this.registry.get(message.channel);
    if (!handler) {
      this.logger.warn(`Kanal topilmadi: ${message.channel}`);
      return;
    }
    try {
      await handler.send(message);
    } catch (err) {
      this.logger.error(
        `Xabar yuborishda xatolik (${message.channel}): ${String(err)}`,
      );
    }
  }
}
