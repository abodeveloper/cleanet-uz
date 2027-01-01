import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Reklama (kampaniya) — «mijoz qaysi reklamadan keldi?» savolining kaliti.
 *
 * Uch xil kuzatiladi, bittasida hammasi ham bo'lishi mumkin:
 * - bot havolasi: `t.me/<bot>?start=c_<code>` — reklama tugmasi yoki QR;
 *   bosgan odam botga kirgach murojaati va odami shu reklamaga yoziladi;
 * - reklama raqami (`phone_number`): shu raqamga tushgan qo'ng'iroq
 *   (Zadarma `callee_number`) shu reklamaniki.
 * Uchinchisi — Instagram «Xabar yozish» reklamasi (`meta_ad_ids`).
 */
export const MARKETING_CHANNELS = [
  'instagram',
  'telegram',
  'facebook',
  'offline',
  'other',
] as const;
export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];

@Entity('marketing_campaigns')
@Index('IDX_marketing_campaigns_company_code', ['companyId', 'code'], {
  unique: true,
})
export class MarketingCampaign extends BaseTenantEntity {
  @Column({ length: 120 })
  name: string;

  /** Qayerda berilgan: Instagram, Telegram kanal, flayer (offline) … */
  @Column({ type: 'varchar', length: 16, default: 'instagram' })
  channel: MarketingChannel;

  /** Bot havolasidagi belgi (`c_<code>`), korxona ichida unikal. */
  @Column({ type: 'varchar', length: 24 })
  code: string;

  /** Reklamaga qo'yilgan alohida telefon raqam (`+998…`), ixtiyoriy. */
  /**
   * Instagram «Xabar yozish» (Click to Direct) reklamalarining Meta ID lari —
   * shu reklamadan kelgan Direct o'zi shu reklamaga yoziladi (2026-11-20).
   */
  @Column({ name: 'meta_ad_ids', type: 'text', array: true, default: () => "'{}'" })
  metaAdIds: string[];

  @Column({ name: 'phone_number', type: 'varchar', length: 20, nullable: true })
  phoneNumber: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  /** Tugagan reklama — ro'yxatda pastda, havolasi baribir ishlaydi. */
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt: Date | null;
}
