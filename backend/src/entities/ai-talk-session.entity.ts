import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * AI bilan ovozli suhbat — har suhbat bitta qator. Vaqt SERVER soati bilan
 * o'lchanadi (brauzer «tirikman» deb turadi): kunlik daqiqa chegarasi va pul
 * hisobi brauzer aytgan songa tayanmasin. Suhbat MATNI bu yerda yo'q — u
 * oddiy suhbat tarixida.
 */
@Entity('ai_talk_sessions')
@Index('IDX_ai_talk_sessions_user_day', ['companyId', 'userId', 'day'])
@Index('IDX_ai_talk_sessions_open', ['lastSeenAt'], {
  where: '"ended_at" IS NULL',
})
export class AiTalkSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** Boshlangan Toshkent biznes kuni — kunlik chegara shu kunga yoziladi. */
  @Column({ type: 'date' })
  day: string;

  @Column({ name: 'key_source', type: 'varchar', length: 16 })
  keySource: 'platform' | 'own';

  /** Provayderdagi suhbat raqami — qayta ulanish va yopish uchun. */
  @Column({ name: 'interaction_id', type: 'varchar', length: 255 })
  interactionId: string;

  @Column({ type: 'int', default: 0 })
  seconds: number;

  @Column({ name: 'input_tokens', type: 'bigint', default: 0 })
  inputTokens: string;

  @Column({ name: 'output_tokens', type: 'bigint', default: 0 })
  outputTokens: string;

  @Column({
    name: 'cost_usd',
    type: 'numeric',
    precision: 12,
    scale: 6,
    default: 0,
  })
  costUsd: string;

  @CreateDateColumn({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz', default: () => 'now()' })
  lastSeenAt: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;
}
