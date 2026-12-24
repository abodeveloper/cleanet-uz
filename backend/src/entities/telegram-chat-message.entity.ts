import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Korxona botidagi mijoz bilan YOZISHMA — «Murojaatlar» da ko'rinadi va
 * operator Cleanet'dan javob yozadi (2026-11-20). Faqat erkin matn: mijozning
 * yozgani (`in`), AI javobi (`out`, `by_ai`) va operator javobi (`out`,
 * `sent_by_id`). Menyu tugmalari va oqim qadamlari yozilmaydi — ular suhbat
 * emas, botning o'z ishi.
 */
@Entity('telegram_chat_messages')
@Index(['companyId', 'chatId', 'sentAt'])
@Index(['requestId', 'sentAt'])
export class TelegramChatMessage extends BaseTenantEntity {
  @Column({ name: 'chat_id', type: 'varchar', length: 64 })
  chatId: string;

  /** `in` — mijozdan, `out` — korxonadan (AI yoki operator). */
  @Column({ type: 'varchar', length: 8 })
  direction: 'in' | 'out';

  @Column({ type: 'text' })
  text: string;

  @Column({ name: 'sent_at', type: 'timestamptz' })
  sentAt: Date;

  @Column({ name: 'request_id', type: 'uuid', nullable: true })
  requestId: string | null;

  /** Cleanet'dan yozgan xodim; AI yoki mijoz bo'lsa null. */
  @Column({ name: 'sent_by_id', type: 'uuid', nullable: true })
  sentById: string | null;

  @Column({ name: 'by_ai', type: 'boolean', default: false })
  byAi: boolean;

  /**
   * Kabinet AI javobi: ostidagi tugmalar va forma qoralamasi
   * (`KabinetAiChatService`). Suhbat qayta ochilganda oxirgi javob tugmasi
   * shundan tiklanadi. Bot mijozi xabarida — `media`: yuborgan fayli belgisi
   * (`telegram-media-view.ts`). Qolgan xabarlarda null.
   */
  @Column({ type: 'jsonb', nullable: true })
  extra: Record<string, unknown> | null;
}
