import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '../../../common/enums';
import { isCustomerSmsKind, smsSegments } from '../../sms/customer-sms';
import { CustomerSmsService } from '../../sms/customer-sms.service';
import { EskizSendRejectedError, EskizSmsService } from '../../sms/eskiz-sms.service';
import {
  ExternalChannel,
  OutboundMessage,
} from './notification-channel.interface';

/**
 * Mijozga SMS — Eskiz, Cleanet platforma hisobi.
 *
 * Faqat `meta.smsKind` li xabar ketadi: matn `sms/customer-sms.ts` dagi
 * qat'iy shablondan (Eskiz moderatsiyasi), router yig'adigan erkin matn
 * SMS bilan HECH QACHON ketmaydi. Telegramdagi mijozga SMS (`meta.hasTelegram`)
 * faqat korxona «hammaga» ni tanlagan bo'lsa. Keyin: korxona yoqqanmi, oylik chegara,
 * takror (navbat qayta ursa) — hammasi `CustomerSmsService` da, iz
 * `sms_messages` da. Xodim parol kodi bu kanaldan emas (`AuthOtpService`).
 */
@Injectable()
export class SmsChannel implements ExternalChannel {
  readonly channel = NotificationChannel.SMS;
  private readonly logger = new Logger(SmsChannel.name);

  constructor(
    private readonly gate: CustomerSmsService,
    private readonly eskiz: EskizSmsService,
  ) {}

  async send(message: OutboundMessage): Promise<void> {
    const kind = message.meta?.smsKind;
    if (!isCustomerSmsKind(kind)) return;

    const orderId =
      typeof message.meta?.orderId === 'string' ? message.meta.orderId : null;
    const dedupeKey =
      typeof message.meta?.smsDedupeKey === 'string'
        ? message.meta.smsDedupeKey
        : null;

    const claim = await this.gate.claim({
      companyId: message.companyId,
      kind,
      phone: message.to,
      orderId,
      dedupeKey,
      segments: smsSegments(message.text),
      hasTelegram: message.meta?.hasTelegram === true,
    });
    if (!claim) return;

    try {
      const res = await this.eskiz.deliver(message.to, message.text);
      if (!res) {
        await this.gate.finish(claim, 'not_configured', null, null);
        return;
      }
      await this.gate.finish(claim, 'sent', res.id, null);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      this.logger.error(`Mijoz SMS yuborilmadi: ${detail}`);
      await this.gate.finish(claim, 'failed', null, detail, {
        rejected: err instanceof EskizSendRejectedError,
      });
    }
  }
}
