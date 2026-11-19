import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Instagram Direct xabari — murojaatdagi suhbat. Kiruvchi (mijoz) va
 * chiquvchi (xodim Cleanet'dan yoki Instagram ilovasidan yozgan — `is_echo`).
 * `mid` bo'yicha unikal: Meta qayta yuborsa takror yozilmaydi.
 */
@Entity('instagram_messages')
@Index('UQ_instagram_messages_mid', ['mid'], { unique: true })
@Index(['companyId', 'igAccountId', 'igsid', 'createdAt'])
@Index(['requestId', 'createdAt'])
export class InstagramMessage extends BaseTenantEntity {
  @Column({ type: 'varchar', length: 255 })
  mid: string;

  @Column({ name: 'ig_account_id', type: 'varchar', length: 64 })
  igAccountId: string;

  /** Mijozning Instagram-scoped ID si. */
  @Column({ type: 'varchar', length: 64 })
  igsid: string;

  /** `in` — mijozdan, `out` — korxonadan. */
  @Column({ type: 'varchar', length: 8 })
  direction: 'in' | 'out';

  @Column({ type: 'text', nullable: true })
  text: string | null;

  /** Rasm/video va h.k. — faqat turi va havolasi (`[{type, url}]`). */
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  attachments: { type: string; url: string | null }[];

  /** Meta yuborgan vaqt (xabar yozilgan payt). */
  @Column({ name: 'sent_at', type: 'timestamptz' })
  sentAt: Date;

  @Column({ name: 'request_id', type: 'uuid', nullable: true })
  requestId: string | null;

  /** Cleanet'dan yozgan xodim; Instagram ilovasidan yozilgan bo'lsa null. */
  @Column({ name: 'sent_by_id', type: 'uuid', nullable: true })
  sentById: string | null;

  /** AI agenti yozgan javob — operator yozgani emas (AI jim bo'lishi shundan). */
  @Column({ name: 'by_ai', type: 'boolean', default: false })
  byAi: boolean;

  /** Chiquvchi xabarni mijoz ko'rdi (`messaging_seen` hodisasi). */
  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;
}
