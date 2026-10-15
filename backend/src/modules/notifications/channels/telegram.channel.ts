import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationChannel } from '../../../common/enums';
import { Company } from '../../../entities/company.entity';
import { TelegramChatPref } from '../../../entities/telegram-chat-pref.entity';
import { companyHasCustomerBot } from '../../companies/company-telegram.util';
import { PlatformSettingsService } from '../../platform-settings/platform-settings.service';
import {
  ExternalChannel,
  OutboundMessage,
} from './notification-channel.interface';

/**
 * Telegram kanali.
 * - Xodim (meta.audience !== 'customer'): doim platforma boti.
 * - Mijoz: FAQAT korxonaning o'z boti. Boti yo'q korxona mijoziga Telegram
 *   xabari yuborilmaydi — platforma boti xodimlar uchun, mijoz uni
 *   ishlatmaydi (va unga hech qachon /start bosmagan bo'lishi mumkin).
 */
@Injectable()
export class TelegramChannel implements ExternalChannel {
  readonly channel = NotificationChannel.TELEGRAM;
  private readonly logger = new Logger(TelegramChannel.name);

  constructor(
    private readonly platform: PlatformSettingsService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(TelegramChatPref)
    private readonly prefRepo: Repository<TelegramChatPref>,
  ) {}

  /**
   * Mijoz xabari uning tilida: router ikkala matnni tayyorlaydi
   * (`meta.textRu`), tanlov shu yerda — chatning saqlangan tili bo'yicha.
   */
  private async localizedText(message: OutboundMessage): Promise<string> {
    const textRu = message.meta?.textRu;
    if (typeof textRu !== 'string' || !textRu) return message.text;
    const pref = await this.prefRepo.findOne({ where: { chatId: message.to } });
    return pref?.locale === 'ru' ? textRu : message.text;
  }

  async send(message: OutboundMessage): Promise<void> {
    const audience = String(message.meta?.audience ?? '');
    const isCustomer = audience === 'customer';

    let token: string | null = null;
    if (isCustomer) {
      const company = message.companyId
        ? await this.companyRepo.findOne({
            where: { id: message.companyId },
            select: ['id', 'telegramBotToken', 'telegramBotUsername'],
          })
        : null;
      if (!companyHasCustomerBot(company)) {
        this.logger.debug(
          `Mijoz xabari: korxona boti yo'q — Telegram'ga yuborilmadi. To: ${message.to}`,
        );
        return;
      }
      token = company!.telegramBotToken!.trim();
    } else {
      token = (await this.platform.getTelegramConfig()).token;
    }

    if (!token) {
      this.logger.warn(
        `Telegram bot tokeni sozlanmagan — yuborilmadi. To: ${message.to}`,
      );
      return;
    }
    await this.dispatch(
      { ...message, text: isCustomer ? await this.localizedText(message) : message.text },
      token,
    );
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
            ...(message.meta?.replyMarkup
              ? { reply_markup: message.meta.replyMarkup }
              : {}),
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
