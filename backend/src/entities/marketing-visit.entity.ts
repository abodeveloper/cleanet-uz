import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Bot havolasi orqali KIRISH — bitta chat bitta reklamaga bir marta
 * sanaladi («nechta odam bosdi»). Qayta bosilsa `last_at` yangilanadi:
 * keyingi murojaat chatning ENG OXIRGI bosgan reklamasiga yoziladi
 * (`CAMPAIGN_ATTRIBUTION_DAYS` ichida). Murojaat va buyurtma alohida
 * (`customer_order_requests.campaign_id`).
 */
@Entity('marketing_visits')
@Index('IDX_marketing_visits_campaign_chat', ['campaignId', 'chatId'], {
  unique: true,
})
@Index('IDX_marketing_visits_chat_last', ['companyId', 'chatId', 'lastAt'])
export class MarketingVisit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'campaign_id', type: 'uuid' })
  campaignId: string;

  @Column({ name: 'chat_id', type: 'varchar', length: 64 })
  chatId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'last_at', type: 'timestamptz', default: () => 'now()' })
  lastAt: Date;
}
