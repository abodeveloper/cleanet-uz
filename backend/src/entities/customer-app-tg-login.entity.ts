import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Brauzerdagi Kabinetga Telegram orqali kirish — bir martalik «chipta».
 *
 * Brauzer chipta oladi va korxona botini `?start=wl_<nonce>` bilan ochadi;
 * bot odamni taniydi (chat ulangan bo'lsa — darhol, aks holda «Raqamni
 * ulashish» dan keyin, yangi odam bo'lsa karta ochiladi) va chiptani
 * `ready` qiladi. Brauzer so'rab turadi va `ready` chiptadan sessiya oladi
 * (`used`). Nonce ochiq saqlanmaydi (sha256), 10 daqiqa yashaydi.
 *
 * Telegram «Login Widget» ATAYLAB ishlatilmagan: u har korxona botiga
 * BotFather'da domen sozlashni talab qiladi.
 */
export type CustomerAppTgLoginStatus = 'pending' | 'ready' | 'used';

@Entity('customer_app_tg_logins')
@Index('UQ_customer_app_tg_logins_nonce', ['nonceHash'], { unique: true })
export class CustomerAppTgLogin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'nonce_hash', type: 'varchar', length: 64 })
  nonceHash: string;

  @Column({ type: 'varchar', length: 8, default: 'pending' })
  status: CustomerAppTgLoginStatus;

  /** Chiptani ochgan chat (bot «Start» bosilganda). */
  @Column({ name: 'chat_id', type: 'varchar', length: 32, nullable: true })
  chatId: string | null;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
