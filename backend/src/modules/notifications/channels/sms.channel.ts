import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel } from '../../../common/enums';
import {
  ExternalChannel,
  OutboundMessage,
} from './notification-channel.interface';

// SMS kanali. O'zbekiston uchun odatda Eskiz.uz yoki Play Mobile ishlatiladi.
// Provayder kaliti (SMS_PROVIDER_TOKEN) sozlanmaguncha xabar faqat log qilinadi —
// arxitektura tayyor, real yuborishni yoqish uchun quyidagi `dispatch` ni to'ldirish kifoya.
@Injectable()
export class SmsChannel implements ExternalChannel {
  readonly channel = NotificationChannel.SMS;
  private readonly logger = new Logger(SmsChannel.name);

  constructor(private readonly config: ConfigService) {}

  async send(message: OutboundMessage): Promise<void> {
    const token = this.config.get<string>('SMS_PROVIDER_TOKEN');
    if (!token) {
      this.logger.warn(
        `SMS provayderi sozlanmagan — yuborilmadi. To: ${message.to} | ${message.text}`,
      );
      return;
    }
    await this.dispatch(message, token);
  }

  // Real provayderga ulash shu yerda: fetch/HTTP so'rov (Eskiz/Play Mobile API).
  private dispatch(message: OutboundMessage, _token: string): Promise<void> {
    this.logger.log(`SMS yuborildi (stub): ${message.to}`);
    // TODO: provayder API'siga HTTP POST (message.to, message.text).
    return Promise.resolve();
  }
}
