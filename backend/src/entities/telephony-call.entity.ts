import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import {
  CallDirection,
  CallStatus,
  TelephonyProviderKind,
} from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';
import { CustomerCallLog } from './customer-call-log.entity';
import { User } from './user.entity';

/**
 * IP telefoniyadan kelgan xom qo'ng'iroq yozuvi.
 *
 * `CustomerCallLog` dan farqi: bu yerga provayder avtomatik yozadi (kim kimga,
 * qachon, necha soniya, yozuv fayli). `CustomerCallLog` esa operatorning
 * biznes izohi — natija nima bo'ldi. Ikkalasi `callLogId` orqali bog'lanadi.
 */
@Entity('telephony_calls')
@Index(['companyId', 'provider', 'externalId'], { unique: true })
@Index(['companyId', 'startedAt'])
@Index(['companyId', 'customerId', 'startedAt'])
export class TelephonyCall extends BaseTenantEntity {
  // Enum tip nomlari TypeORM standartida (`<jadval>_<ustun>_enum`) qoldirilgan.
  // Bitta tipni ikki jadvalda ulashsak, `synchronize` uni ikki marta
  // yaratmoqchi bo'lib «type already exists» xatosini beradi.
  @Column({ type: 'enum', enum: TelephonyProviderKind })
  provider: TelephonyProviderKind;

  /** Provayderdagi qo'ng'iroq ID (Zadarma: `pbx_call_id`). Idempotentlik kaliti. */
  @Column({ name: 'external_id', length: 128 })
  externalId: string;

  @Column({ type: 'enum', enum: CallDirection })
  direction: CallDirection;

  @Column({ type: 'enum', enum: CallStatus, default: CallStatus.RINGING })
  status: CallStatus;

  /** Qo'ng'iroq qilgan raqam (kiruvchida — mijoz). */
  @Column({ name: 'caller_number', length: 32 })
  callerNumber: string;

  /** Chaqirilgan raqam (kiruvchida — korxona DID raqami). */
  @Column({
    name: 'callee_number',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  calleeNumber: string | null;

  /** Xodimning ichki raqami (masalan `101`). */
  @Column({
    name: 'internal_extension',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  internalExtension: string | null;

  /** Raqam bo'yicha topilgan mijoz. Notanish raqamda `null`. */
  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  /** Ichki raqam bo'yicha topilgan xodim. */
  @Column({ name: 'operator_id', type: 'uuid', nullable: true })
  operatorId: string | null;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'answered_at', type: 'timestamptz', nullable: true })
  answeredAt: Date | null;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @Column({ name: 'duration_sec', type: 'int', default: 0 })
  durationSec: number;

  /** Yozuv fayli identifikatori (Zadarma: `call_id_with_rec`). */
  @Column({
    name: 'recording_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  recordingId: string | null;

  /**
   * Bizning saqlagichimizdagi nisbiy yo'l (masalan
   * `<company_id>/<call_id>.mp3`). Provayderdagi yozuv o'chib ketsa ham
   * fayl bizda qoladi. `null` — hali yuklab olinmagan.
   */
  @Column({
    name: 'recording_path',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  recordingPath: string | null;

  @Column({ name: 'recording_size', type: 'bigint', nullable: true })
  recordingSize: string | null;

  @Column({ name: 'recording_fetched_at', type: 'timestamptz', nullable: true })
  recordingFetchedAt: Date | null;

  /** Nechta marta yuklab olishga urinilgani — tinimsiz urinishning oldini oladi. */
  @Column({ name: 'recording_attempts', type: 'int', default: 0 })
  recordingAttempts: number;

  /** Operatorning biznes izohi bilan bog'lanish (ixtiyoriy). */
  @Column({ name: 'call_log_id', type: 'uuid', nullable: true })
  callLogId: string | null;

  /**
   * Javobsiz kiruvchi qo'ng'iroq qaysi so'rovga yozilgani
   * (`MissedCallRequestsService`). Bo'sh — hali ko'rilmagan; navbat uni
   * `IS NULL` sharti bilan ATOMAR egallaydi, ya'ni bir qo'ng'iroq ikki
   * marta sanalmaydi.
   */
  @Column({ name: 'order_request_id', type: 'uuid', nullable: true })
  orderRequestId: string | null;

  /**
   * Provayderdan kelgan xom payload. Hujjatlar to'liq emas va maydonlar
   * o'zgarishi mumkin — xomini saqlab qo'yamiz, mapping xato bo'lsa
   * ma'lumot yo'qolmaydi va qayta ishlash mumkin bo'ladi.
   */
  @Column({ name: 'raw_payload', type: 'jsonb', nullable: true })
  rawPayload: Record<string, unknown> | null;

  @ManyToOne(() => Customer, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'operator_id' })
  operator: User | null;

  @ManyToOne(() => CustomerCallLog, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'call_log_id' })
  callLog: CustomerCallLog | null;
}
