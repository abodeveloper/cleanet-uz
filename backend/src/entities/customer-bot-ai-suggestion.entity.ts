import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * AI o'rganish TAKLIFI — mijozlar so'ragan va AI bilmagan (yoki operator
 * javob bergan) savoldan tayyorlangan savol-javob qoralamasi
 * (`CustomerBotAiLearningService`). Rahbar tasdiqlamaguncha AI bilimiga
 * KIRMAYDI (rahbar qarori, 2026-11-30): operatorning bitta mijozga aytgan
 * va'dasi hammaga qoida bo'lib qolmasin. Tasdiqlansa — `ai.faq` ga qo'shiladi.
 *
 * `answer` bo'sh bo'lishi mumkin: AI bilmagan, operator ham yozmagan savol —
 * rahbar javobni o'zi yozadi.
 */
export type CustomerBotAiSuggestionStatus = 'pending' | 'approved' | 'rejected';

@Entity('customer_bot_ai_suggestions')
@Index('IDX_customer_bot_ai_suggestions_status', ['companyId', 'status'])
export class CustomerBotAiSuggestion extends BaseTenantEntity {
  @Column({ type: 'text' })
  question: string;

  @Column({ type: 'text', default: '' })
  answer: string;

  /** Rahbar uchun dalil: qaysi mijoz savollari va operator javoblaridan (≤ 3). */
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  examples: { question: string; answer: string | null }[];

  /** Nechta suhbatda shu savol bo'lgan — ko'pi yuqorida. */
  @Column({ type: 'int', default: 1 })
  hits: number;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: CustomerBotAiSuggestionStatus;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @Column({ name: 'decided_by_id', type: 'uuid', nullable: true })
  decidedById: string | null;
}
