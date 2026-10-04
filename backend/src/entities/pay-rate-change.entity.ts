import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import type { WorkRateDiff } from '../modules/payroll/rate-change/rate-change-rules';

/** Tarif qayerda o'zgardi — qo'llashda qaysi yo'l chaqirilishini aytadi. */
export enum PayRateChangeSource {
  /** Xizmat tariflari (`services.washer_rate` …) — korxona bo'yicha. */
  SERVICE_RATES = 'service_rates',
  /** Ish haqi sozlamasidagi foizlar va hisoblash usuli — korxona bo'yicha. */
  SETTINGS = 'settings',
  /** Bitta xodimning shaxsiy ish tarifi. */
  PLAN = 'plan',
}

export enum PayRateChangeStatus {
  SCHEDULED = 'scheduled',
  APPLIED = 'applied',
  CANCELLED = 'cancelled',
}

/**
 * ISH TARIFI o'zgarishi — «qachondan amal qiladi» va «kimga ta'sir qildi».
 *
 * Nega alohida jadval: ish tarifi (so'm/m², foiz) `services`,
 * `payroll_settings` va `compensation_plans` da BITTA joriy qiymat bo'lib
 * turadi va ish TUGAGAN paytda buyumga yoziladi. Ilgari yangi qiymat
 * saqlangan zahoti amal qilardi: kun o'rtasida o'zgarsa ertalabki gilam
 * eski, kechqurungisi yangi narxda hisoblanar, xodim esa hech narsa
 * bilmasdi.
 *
 * Endi o'zgarish shu yerda turadi:
 * - `scheduled` — hali kuchga kirmagan; `effective_at` kelganda scheduler
 *   `patch` ni o'sha manba yo'li bilan qo'llaydi (joriy qiymat o'sha
 *   paytgacha ESKI bo'lib qoladi, ya'ni ish eski narxda yoziladi);
 * - `applied` — kuchga kirgan (darhol yoki rejaga ko'ra);
 * - `cancelled` — rahbar kuchga kirmasdan bekor qilgan.
 *
 * `worker_changes` — HAR XODIM uchun amaldagi farq (shaxsiy tarifi bor
 * xodimda korxona tarifi o'zgarsa ham farq bo'lmaydi va unga xabar
 * bormaydi). Xodimning «tarifim qachon o'zgargan?» tarixi shu ustundan.
 */
@Entity('pay_rate_changes')
@Index(['companyId', 'status', 'effectiveAt'])
export class PayRateChange extends BaseTenantEntity {
  @Column({ type: 'enum', enum: PayRateChangeSource })
  source: PayRateChangeSource;

  /** `plan` manbasida — qaysi xodim. */
  @Column({ name: 'worker_id', type: 'uuid', nullable: true })
  workerId: string | null;

  @Column({
    type: 'enum',
    enum: PayRateChangeStatus,
    default: PayRateChangeStatus.SCHEDULED,
  })
  status: PayRateChangeStatus;

  /** Shu lahzadan amal qiladi. */
  @Column({ name: 'effective_at', type: 'timestamptz' })
  effectiveAt: Date;

  /** Qo'llanadigan qiymatlar — manba DTO'sining FAQAT o'zgargan qismi. */
  @Column({ type: 'jsonb' })
  patch: Record<string, unknown>;

  /**
   * Rahbar ko'radigan o'zgarish — MAYDON darajasida (qaysi xizmat/foiz,
   * nimadan nimaga). Shakli xodim farqi bilan bir xil (`WorkRateDiff`),
   * ya'ni ekranda bitta renderer ikkalasini ham chizadi.
   */
  @Column({ name: 'field_changes', type: 'jsonb', default: () => "'[]'" })
  fieldChanges: WorkRateDiff[];

  /**
   * `{ [workerId]: WorkRateDiff[] }` — har xodimning amaldagi farqi.
   * Rejalashtirilganda hisoblanadi, qo'llanganda QAYTA hisoblanadi
   * (orada xodim qo'shilgan yoki shaxsiy tarif o'zgargan bo'lishi mumkin).
   */
  @Column({ name: 'worker_changes', type: 'jsonb', default: () => "'{}'" })
  workerChanges: Record<string, WorkRateDiff[]>;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @Column({ name: 'applied_at', type: 'timestamptz', nullable: true })
  appliedAt: Date | null;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'cancelled_by_id', type: 'uuid', nullable: true })
  cancelledById: string | null;

  /** Qo'llash yiqilsa — oxirgi xato (scheduler keyingi daqiqada qayta uradi). */
  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;
}
