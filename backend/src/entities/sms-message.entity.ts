import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Mijozga yuborilgan (yoki yuborilmagan) SMS izi.
 * Uch vazifa: (1) navbat qayta ursa pullik SMS ikkinchi marta ketmasin
 * (`dedupe_key` unikal), (2) korxonaning oylik chegarasi shu jadvaldan
 * sanaladi, (3) yuborilmagan SMS sababi ko'rinsin (`status`, `error`).
 * Telefon raqami to'liq saqlanmaydi — oxirgi 4 raqam yetarli.
 */
export type SmsMessageStatus =
  | 'pending'
  | 'sent'
  | 'failed'
  | 'limit'
  /** Mijoz SMS'dan voz kechgan (`customers.sms_opt_out`). */
  | 'opted_out'
  | 'not_configured'
  /** Tekin qism tugagan (yoki tannarx rejimi) va SMS balansi yetmadi. */
  | 'no_balance';

/** SMS kim hisobidan ketdi — `billed` ustuni. */
export type SmsBilled = 'quota' | 'balance' | 'cleanet';

@Entity('sms_messages')
@Index('IDX_sms_messages_company_created', ['companyId', 'createdAt'])
@Index('UQ_sms_messages_dedupe', ['dedupeKey'], {
  unique: true,
  where: '"dedupe_key" IS NOT NULL',
})
export class SmsMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  /** `on_way` | `ready` | `pickup_reminder` | `debt`. */
  @Column({ type: 'varchar', length: 24 })
  kind: string;

  @Column({ name: 'phone_tail', type: 'varchar', length: 4 })
  phoneTail: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: SmsMessageStatus;

  @Column({ type: 'int', default: 1 })
  segments: number;

  @Column({ name: 'provider_id', type: 'varchar', length: 64, nullable: true })
  providerId: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  error: string | null;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  /**
   * Balansdan yechilgan yakuniy summa (Eskiz haqiqiy narxi + korxona ustamasi).
   * `null` — hali yakunlanmagan yoki balansdan to'lanmagan (tekin qism, Cleanet).
   */
  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  cost: string | null;

  /**
   * Eskiz haqiqiy narxi (ustamasiz), yakunda yoziladi — Cleanet daromadi =
   * `cost` − shu. `null` — narx aniqlanmagan yoki 2026-12-07 dan oldingi qator.
   */
  @Column({
    name: 'eskiz_cost',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  eskizCost: string | null;

  /**
   * Kim hisobidan ketdi (2026-12-05): `quota` — tarifdagi tekin qism,
   * `balance` — korxona SMS balansi, `cleanet` — tekin qism ham balans ham
   * tugagan, lekin kirish kodi baribir ketdi (Cleanet to'laydi). Eski
   * qatorlar va ketmaganlar — `NULL`.
   */
  @Column({ type: 'varchar', length: 8, nullable: true })
  billed: SmsBilled | null;

  /** Navbat qayta urinishidan himoya. Bo'sh — scheduler o'z claim kaliti bilan. */
  @Column({ name: 'dedupe_key', type: 'varchar', length: 160, nullable: true })
  dedupeKey: string | null;
}
