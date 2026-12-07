import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

/**
 * AI tasdiq kartasining BIR MARTALIK belgisi — faqat pul amallarida
 * (`record_expense`, `receive_debt`, `send_pay_link`; owner 2026-12-07).
 * Boshqa kartalar holatsiz (imzolangan token): ikki marta bosilsa ikkinchisi
 * zararsiz. Pulda esa ikki bosish — ikki chiqim. `id` — tokenning `jti` si:
 * bajarishdan OLDIN yoziladi, ikkinchi urinish PK ga uriladi. `ref_id` —
 * yaratilgan yozuv (chiqim, to'lov): «AI orqali yozilgan» izi.
 */
@Entity('assistant_action_uses')
@Index('IDX_assistant_action_uses_ref', ['companyId', 'refId'])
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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
