import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Platforma (SaaS) sozlamalari — bitta qator (id = 'default'). */
@Entity('platform_settings')
export class PlatformSettings {
  @PrimaryColumn({ type: 'varchar', length: 32 })
  id: string;

  @Column({
    name: 'telegram_bot_token',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  telegramBotToken: string | null;

  @Column({
    name: 'telegram_bot_username',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  telegramBotUsername: string | null;

  @Column({
    name: 'telegram_webhook_secret',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  telegramWebhookSecret: string | null;

  /** Google Gemini API kaliti (AI yordamchi). */
  @Column({
    name: 'gemini_api_key',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  geminiApiKey: string | null;

  /** Masalan: gemini-2.5-flash */
  @Column({
    name: 'gemini_model',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  geminiModel: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
