import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Reklamaga sarflangan pul (Meta Ads Manager'dan rahbar o'zi kiritadi).
 * Kassa daftariga YOZILMAYDI — bu faqat «bitta buyurtma necha pulga
 * tushdi» hisobi uchun; pul chiqimi kerak bo'lsa «Chiqim» da alohida.
 */
@Entity('marketing_spends')
@Index('IDX_marketing_spends_campaign_day', [
  'companyId',
  'campaignId',
  'spentOn',
])
export class MarketingSpend extends BaseTenantEntity {
  @Column({ name: 'campaign_id', type: 'uuid' })
  campaignId: string;

  /** Sarf kuni (Toshkent kalendar sanasi). */
  @Column({ name: 'spent_on', type: 'date' })
  spentOn: string;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;
}
