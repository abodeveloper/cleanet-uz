import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('telegram_bot_sessions')
@Index(['botKey', 'chatId'], { unique: true })
export class TelegramBotSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  /** `platform` yoki `company:{uuid}` — bir chat ikki botda alohida session. */
  @Column({ name: 'bot_key', length: 80, default: 'platform' })
  botKey: string;

  @Column({ name: 'chat_id', length: 64 })
  chatId: string;

  @Column({ length: 64 })
  state: string;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, unknown> | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
