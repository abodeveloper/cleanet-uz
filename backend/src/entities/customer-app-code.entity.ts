import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Mijoz Kabinetining bir martalik kodi — brauzerda SMS bilan kirish
 * (`login`), oila a'zosini kod bilan qo'shish (`family`) va asosiy raqamni
 * almashtirish (`phone` — kod YANGI raqamga).
 *
 * Xodim OTP (`auth_otp_codes`) dan ATAYLAB alohida: u yerdagi kod parolni
 * almashtiradi, bu yerdagisi mijoz sessiyasini ochadi — bitta jadval bir
 * qoidaning kodi ikkinchisida ishlatilish yo'lini ochardi.
 *
 * Kod hech qachon ochiq saqlanmaydi. Raqam bazada bo'lmasa ham qator
 * yoziladi (`customer_id` bo'sh, `channel = 'none'`) — kutish va kunlik
 * chegara hammaga bir xil, javobdan kim mijoz ekani bilinmaydi.
 */
export type CustomerAppCodePurpose = 'login' | 'family' | 'phone';
export type CustomerAppCodeChannel = 'sms' | 'telegram' | 'none';

@Entity('customer_app_codes')
@Index('IDX_customer_app_codes_phone', ['companyId', 'phone', 'createdAt'])
export class CustomerAppCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ type: 'varchar', length: 12 })
  purpose: CustomerAppCodePurpose;

  /** Kod yuborilgan raqam (`+998…`). */
  @Column({ type: 'varchar', length: 20 })
  phone: string;

  /** Kirish — shu karta; oila — karta EGASI (kod unga boradi). */
  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  /** Oila kodi — kim so'radi (kodni faqat u ishlata oladi). */
  @Column({ name: 'requester_id', type: 'uuid', nullable: true })
  requesterId: string | null;

  @Column({ type: 'varchar', length: 10 })
  channel: CustomerAppCodeChannel;

  @Column({ name: 'code_hash', type: 'varchar', length: 64 })
  codeHash: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'consumed_at', type: 'timestamptz', nullable: true })
  consumedAt: Date | null;
}
