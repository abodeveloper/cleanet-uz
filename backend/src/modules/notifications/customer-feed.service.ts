import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, Repository } from 'typeorm';
import {
  CustomerAppMessage,
  type CustomerFeedKind,
  type FeedFacts,
  type FeedText,
} from '../../entities/customer-app-message.entity';

/** Kabinetdagi «Xabarlar» shuncha kun saqlanadi. */
export const CUSTOMER_FEED_DAYS = 90;

/**
 * Lenta yozuvi — mijoz xabari yasalayotganda `meta.feed` ga qo'yiladi va
 * Telegram uni QABUL QILGANDAN keyin yoziladi (`TelegramChannel`). Matn
 * HTML'siz: ilova Telegram belgilarini chizmaydi.
 */
export type CustomerFeedDraft = {
  customerId: string;
  orderId?: string | null;
  orderNumber?: number | null;
  kind: CustomerFeedKind;
  title: FeedText;
  facts?: FeedFacts | null;
  note?: FeedText | null;
  dedupeKey?: string | null;
};

export function isFeedDraft(v: unknown): v is CustomerFeedDraft {
  if (!v || typeof v !== 'object') return false;
  const d = v as Partial<CustomerFeedDraft>;
  return (
    typeof d.customerId === 'string' && typeof d.kind === 'string' && !!d.title
  );
}

/** Telegram HTML belgilarini olib tashlaydi (fakt qiymatlari `esc` dan o'tgan bo'lishi mumkin). */
export function plainText(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

@Injectable()
export class CustomerFeedService {
  private readonly logger = new Logger(CustomerFeedService.name);

  constructor(
    @InjectRepository(CustomerAppMessage)
    private readonly repo: Repository<CustomerAppMessage>,
  ) {}

  /** Yozuv yiqilsa xabar yuborilishi buzilmaydi — faqat log. Takror kalit jim o'tkaziladi. */
  async record(companyId: string, draft: CustomerFeedDraft): Promise<void> {
    try {
      const clean = (t: FeedText): FeedText => ({
        uz: plainText(t.uz),
        ru: plainText(t.ru),
      });
      await this.repo
        .createQueryBuilder()
        .insert()
        .into(CustomerAppMessage)
        .values({
          companyId,
          customerId: draft.customerId,
          orderId: draft.orderId ?? null,
          orderNumber: draft.orderNumber ?? null,
          kind: draft.kind,
          title: clean(draft.title),
          facts: draft.facts
            ? {
                uz: draft.facts.uz.map(
                  ([l, v]) => [plainText(l), plainText(v)] as [string, string],
                ),
                ru: draft.facts.ru.map(
                  ([l, v]) => [plainText(l), plainText(v)] as [string, string],
                ),
              }
            : null,
          note: draft.note ? clean(draft.note) : null,
          dedupeKey: draft.dedupeKey ? draft.dedupeKey.slice(0, 200) : null,
        })
        .orIgnore()
        .execute();
    } catch (err) {
      this.logger.warn(
        `Mijoz xabari lentaga yozilmadi: ${(err as Error).message}`,
      );
    }
  }

  list(
    companyId: string,
    customerId: string,
    limit = 60,
  ): Promise<CustomerAppMessage[]> {
    return this.repo.find({
      where: { companyId, customerId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  unreadCount(companyId: string, customerId: string): Promise<number> {
    return this.repo.count({
      where: { companyId, customerId, readAt: IsNull() },
    });
  }

  /** O'qildi — faqat O'Z xabarlari; `ids` bo'lmasa hammasi. */
  async markRead(
    companyId: string,
    customerId: string,
    ids?: string[],
  ): Promise<void> {
    await this.repo.update(
      {
        companyId,
        customerId,
        readAt: IsNull(),
        ...(ids?.length ? { id: In(ids) } : {}),
      },
      { readAt: new Date() },
    );
  }
}

/**
 * Eski xabarlarni tozalash — FAQAT bildirishnomalar modulida ro'yxatdan
 * o'tadi (servisning o'zi ikki modulda bor, cron ikki marta yurmasin).
 */
@Injectable()
export class CustomerFeedPurge {
  constructor(
    @InjectRepository(CustomerAppMessage)
    private readonly repo: Repository<CustomerAppMessage>,
  ) {}

  @Cron('20 3 * * *')
  async purgeOld(): Promise<void> {
    const edge = new Date(Date.now() - CUSTOMER_FEED_DAYS * 86_400_000);
    await this.repo.delete({ createdAt: LessThan(edge) });
  }
}
