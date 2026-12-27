import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationChannel } from '../../../common/enums';
import { Company } from '../../../entities/company.entity';
import { TelegramChatPref } from '../../../entities/telegram-chat-pref.entity';
import { companyHasCustomerBot } from '../../companies/company-telegram.util';
import { CustomerFeedService, isFeedDraft } from '../customer-feed.service';
import { PlatformSettingsService } from '../../platform-settings/platform-settings.service';
import {
  ExternalChannel,
  OutboundMessage,
} from './notification-channel.interface';
import { withBotLocale } from '../../telegram-bot/telegram-locale';
import { CompanyFeaturesService } from '../../../common/services/company-features.service';
import { withKabinetButton } from './customer-kabinet-button';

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
    private readonly feed: CustomerFeedService,
    private readonly features: CompanyFeaturesService,
  ) {}

  /**
   * Mijoz xabari uning tilida: router ikkala matnni tayyorlaydi
   * (`meta.textRu`), tanlov shu yerda — chatning saqlangan tili bo'yicha.
   */
  /** Mijoz tilidagi matn va tugmalar (`textRu`, `replyMarkupRu`). */
  private async localized(message: OutboundMessage): Promise<OutboundMessage> {
    const textRu = message.meta?.textRu;
    const markupRu = message.meta?.replyMarkupRu;
    const hasRu = (typeof textRu === 'string' && !!textRu) || !!markupRu;
    const pref = hasRu
      ? await this.prefRepo.findOne({ where: { chatId: message.to } })
      : null;
    const ru = pref?.locale === 'ru';
    const feed = message.meta?.feed;
    const own = ru && markupRu ? markupRu : message.meta?.replyMarkup;
    // Tarifda Kabinet yo'q — tugma ochilmaydigan sahifaga olib borardi.
    const kabinet =
      !!message.companyId &&
      (await this.features.has(message.companyId, 'kabinet'));
    const replyMarkup = withBotLocale(ru ? 'ru' : 'uz', () =>
      withKabinetButton(
        own,
        message.companyId,
        kabinet && !message.meta?.family && isFeedDraft(feed) ? feed : null,
      ),
    );
    return {
      ...message,
      text: ru && typeof textRu === 'string' && textRu ? textRu : message.text,
      meta: { ...message.meta, ...(replyMarkup ? { replyMarkup } : {}) },
    };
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
        // Bot uzilgan, mijozda eski chat qolgan — xabar Kabinetda baribir
        // tursin (Telegram'siz mijozdagidek).
        await this.record(message);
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
      isCustomer ? await this.localized(message) : message,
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
      if (!res.ok) this.logger.error(`Telegram xatolik: ${res.status}`);
    } catch (err) {
      this.logger.error(`Telegram yuborishda xatolik: ${String(err)}`);
    }
    // Kabinetdagi «Xabarlar» — Telegram rad etsa ham (bot bloklangan):
    // Kabinet o'z kanali, mijoz u yerda ko'rsin. Takror — `dedupeKey`.
    await this.record(message);
  }

  private async record(message: OutboundMessage): Promise<void> {
    if (message.companyId && isFeedDraft(message.meta?.feed)) {
      await this.feed.record(message.companyId, message.meta.feed);
    }
  }
}
