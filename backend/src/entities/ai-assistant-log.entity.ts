import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** AI yordamchi so‘rovlari (analiz + bilim yaxshilash). Javob matni ham saqlanadi (feedback halqasi). */
@Entity('ai_assistant_logs')
@Index(['createdAt'])
@Index(['companyId', 'createdAt'])
@Index(['pagePath', 'createdAt'])
export class AiAssistantLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid', nullable: true })
  companyId: string | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ name: 'user_role', type: 'varchar', length: 50, nullable: true })
  userRole: string | null;

  @Column({ name: 'page_path', type: 'varchar', length: 200, nullable: true })
  pagePath: string | null;

  @Column({ name: 'locale', type: 'varchar', length: 20, nullable: true })
  locale: string | null;

  /** Savol matni (max 500 belgi, privacy uchun qisqartiriladi). */
  @Column({ name: 'message', type: 'varchar', length: 500 })
  message: string;

  @Column({ name: 'success', type: 'boolean', default: true })
  success: boolean;

  @Column({ name: 'model', type: 'varchar', length: 80, nullable: true })
  model: string | null;

  @Column({ name: 'latency_ms', type: 'int', nullable: true })
  latencyMs: number | null;

  @Column({ name: 'sources', type: 'simple-array', nullable: true })
  sources: string[] | null;

  /** AI javobi (feedback/tahlil uchun, qisqartirilgan). */
  @Column({ name: 'answer', type: 'text', nullable: true })
  answer: string | null;

  /** Qidiruv rejimi va belgilar: `semantic+tools+pfail+ui:…`. */
  @Column({
    name: 'retrieval_mode',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  retrievalMode: string | null;

  /** `gemini` | `anthropic` — model nomi yolg'iz buni aytmaydi. */
  @Column({ name: 'provider', type: 'varchar', length: 20, nullable: true })
  provider: string | null;

  /** Savolga ketgan BARCHA chaqiruvlar (reja, amal, javob) yig'indisi. */
  @Column({ name: 'input_tokens', type: 'int', nullable: true })
  inputTokens: number | null;

  @Column({ name: 'output_tokens', type: 'int', nullable: true })
  outputTokens: number | null;

  /** Taxminiy narx ($); narx noma'lum bo'lsa bo'sh. */
  @Column({
    name: 'cost_usd',
    type: 'numeric',
    precision: 12,
    scale: 6,
    nullable: true,
  })
  costUsd: string | null;

  @Column({
    name: 'error_message',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  errorMessage: string | null;

  /** Xodim bahosi: 1 — foydali, -1 — foydasiz; bo'sh — baholanmagan. */
  @Column({ type: 'smallint', nullable: true })
  feedback: number | null;

  /** 👎 da ixtiyoriy izoh — nima noto'g'ri edi. */
  @Column({
    name: 'feedback_note',
    type: 'varchar',
    length: 300,
    nullable: true,
  })
  feedbackNote: string | null;

  @Column({ name: 'feedback_at', type: 'timestamptz', nullable: true })
  feedbackAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
