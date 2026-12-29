import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

/**
 * AI tasdiq kartasining BIR MARTALIK belgisi — pul amallari
 * (`record_expense`, `receive_debt`, `send_pay_link`; owner 2026-12-07) va
 * `create_order_draft` (ikki bosish — ikkita buyurtma, 2026-12-15).
 * Bularda ikki bosish — ikki amal. Boshqa kartalar holatsiz (imzolangan
 * token), ular bajarilgach yoziladi: AI nima qilinganini bilsin (2026-12-30). `id` — tokenning `jti` si:
 * bajarishdan OLDIN yoziladi, ikkinchi urinish PK ga uriladi. `ref_id` —
 * yaratilgan yozuv (chiqim, to'lov, buyurtma): «AI orqali yozilgan» izi.
 */
@Entity('assistant_action_uses')
@Index('IDX_assistant_action_uses_ref', ['companyId', 'refId'])
@Index('IDX_assistant_action_uses_recent', ['companyId', 'userId', 'createdAt'])
export class AssistantActionUse {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 30 })
  type: string;

  @Column({ name: 'ref_id', type: 'varchar', length: 80, nullable: true })
  refId: string | null;

  /** Nima bo'lgani bir gapda (o'zbekcha) — AI javobi va prompti uchun. */
  @Column({ type: 'varchar', length: 400, nullable: true })
  summary: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
