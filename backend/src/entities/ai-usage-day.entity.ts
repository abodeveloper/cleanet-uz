import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * AI yordamchi sarfi — xodim × Toshkent biznes kuni bo'yicha bitta qator.
 *
 * Savollar jurnali (`ai_assistant_logs`) bunga yaramaydi: u odatda bir
 * hafta saqlanadi va tozalanadi, oylik pul chegarasi va «bu oy qancha
 * sarflandi?» esa butun oyni ko'rishi kerak. Qator ATOMAR oshiriladi
 * (`INSERT … ON CONFLICT DO UPDATE`) — parallel savollar sanoqni yo'qotmaydi.
 */
@Entity('ai_usage_days')
@Index(
  'UQ_ai_usage_days_user_day_source',
  ['companyId', 'userId', 'day', 'keySource'],
  { unique: true },
)
@Index('IDX_ai_usage_days_day', ['day'])
export class AiUsageDay {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /**
   * Qaysi kalit bilan: `platform` (Cleanet — oylik $ hisobiga kiradi) yoki
   * `own` (korxona o'zi to'laydi — faqat ko'rsatiladi).
   */
  @Column({
    name: 'key_source',
    type: 'varchar',
    length: 16,
    default: 'platform',
  })
  keySource: 'platform' | 'own';

  /** Toshkent biznes kuni. */
  @Column({ type: 'date' })
  day: string;

  /** Modelga yetgan savollar (keshdan berilgan javob sanalmaydi). */
  @Column({ type: 'int', default: 0 })
  questions: number;

  @Column({ name: 'input_tokens', type: 'bigint', default: 0 })
  inputTokens: string;

  @Column({ name: 'output_tokens', type: 'bigint', default: 0 })
  outputTokens: string;

  /** Taxminiy narx; narxi noma'lum chaqiruvlar qo'shilmaydi. */
  @Column({
    name: 'cost_usd',
    type: 'numeric',
    precision: 12,
    scale: 6,
    default: 0,
  })
  costUsd: string;
}
