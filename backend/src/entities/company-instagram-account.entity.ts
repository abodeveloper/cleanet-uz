import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Korxonaning ulangan Instagram professional hisobi (Meta Unified login).
 *
 * Token — Business Integration System User Access Token: korxonaning biznes
 * portfeliniki, ulagan odamniki EMAS. Bazada SHIFRLANGAN (`secret-box`),
 * uzunligi o'zgaruvchan — shuning uchun `text`. Bitta hisob butun
 * platformada faqat BITTA korxonada faol (qisman unikal indeks): webhook
 * korxonani faqat `entry.id` bo'yicha topadi.
 */
@Entity('company_instagram_accounts')
@Index('UQ_company_instagram_accounts_active', ['igAccountId'], {
  unique: true,
  where: '"disconnected_at" IS NULL',
})
export class CompanyInstagramAccount extends BaseTenantEntity {
  /** Instagram professional hisob ID (webhook `entry.id`). */
  @Column({ name: 'ig_account_id', type: 'varchar', length: 64 })
  igAccountId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  username: string | null;

  /** Korxonaning Meta biznes portfeli ID — tokenni yangilash uchun. */
  @Column({
    name: 'client_business_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  clientBusinessId: string | null;

  @Column({ name: 'access_token', type: 'text', nullable: true, select: false })
  accessToken: string | null;

  /** Webhook obunasi (`subscribed_apps`) muvaffaqiyatli bo'ldimi. */
  @Column({ type: 'boolean', default: false })
  subscribed: boolean;

  /** Meta oxirgi xatosi (token, obuna, yuborish) — ekranda ko'rinadi. */
  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;

  @Column({ name: 'connected_by_id', type: 'uuid', nullable: true })
  connectedById: string | null;

  @Column({ name: 'disconnected_at', type: 'timestamptz', nullable: true })
  disconnectedAt: Date | null;
}
