import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Service } from './service.entity';

export type AnnouncementKind = 'promo' | 'news' | 'notice';
export type AnnouncementButton = 'order' | 'details' | 'none';
export type AnnouncementAudience = 'all' | 'customers' | 'prospects';
export type AnnouncementStatus = 'draft' | 'published';
/** Botga yuborish: kutilmoqda → yuborilmoqda → tugadi; yoki bekor. */
export type AnnouncementBotStatus = 'scheduled' | 'sending' | 'sent' | 'cancelled';

/**
 * Mijozlar uchun e'lon (aksiya, yangilik, ish tartibi) — Kabinet bosh
 * sahifasida va ixtiyoriy ravishda korxona botida.
 *
 * «Amalda / rejalashtirilgan / tugagan» USTUNDA saqlanmaydi — `status`
 * (qoralama / e'lon qilingan) va sanalardan hisoblanadi
 * (`announcement-rules.ts` → `announcementPhase`).
 *
 * SMS bilan e'lon YUBORILMAYDI — Eskiz shartnomasi reklamani taqiqlaydi.
 */
@Entity('announcements')
@Index('IDX_announcements_company_status', ['companyId', 'status'])
export class Announcement extends BaseTenantEntity {
  @Column({ type: 'varchar', length: 16, default: 'promo' })
  kind: AnnouncementKind;

  @Column({ type: 'varchar', length: 120 })
  title: string;

  @Column({ type: 'varchar', length: 800, default: '' })
  body: string;

  /** `/uploads/announcements/<korxona>/…` — faqat o'z yuklamasi. */
  @Column({ type: 'varchar', length: 512, nullable: true })
  photo: string | null;

  @Column({ type: 'varchar', length: 16, default: 'order' })
  button: AnnouncementButton;

  /** «Buyurtma berish» shu xizmatni oldindan tanlaydi; bo'sh — hammasi. */
  @Column({ name: 'service_id', type: 'uuid', nullable: true })
  serviceId: string | null;

  @ManyToOne(() => Service, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'service_id' })
  service?: Service | null;

  @Column({ type: 'varchar', length: 16, default: 'all' })
  audience: AnnouncementAudience;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: AnnouncementStatus;

  @Column({ name: 'starts_at', type: 'timestamptz' })
  startsAt: Date;

  /** Bo'sh — muddatsiz (rahbar o'zi tugatadi). */
  @Column({ name: 'ends_at', type: 'timestamptz', nullable: true })
  endsAt: Date | null;

  /** Kabinet bosh sahifasida birinchi bo'lib tursin. */
  @Column({ type: 'boolean', default: false })
  pinned: boolean;

  // ─── Botga yuborish ──────────────────────────────────────────────────

  @Column({ name: 'bot_status', type: 'varchar', length: 16, nullable: true })
  botStatus: AnnouncementBotStatus | null;

  /** Qachon yuboriladi (kechasi bo'lsa — ertalab). */
  @Column({ name: 'bot_send_at', type: 'timestamptz', nullable: true })
  botSendAt: Date | null;

  @Column({ name: 'bot_started_at', type: 'timestamptz', nullable: true })
  botStartedAt: Date | null;

  @Column({ name: 'bot_finished_at', type: 'timestamptz', nullable: true })
  botFinishedAt: Date | null;

  /** Yuborish boshlanganda auditoriya surati (nechta chatga). */
  @Column({ name: 'bot_total', type: 'int', default: 0 })
  botTotal: number;

  // ─── SMS (reklama) — `modules/announcement-sms` ──────────────────────

  /** Rahbar yozgan SMS matni (korxona nomi va rad etish qatorisiz). */
  @Column({ name: 'sms_text', type: 'varchar', length: 400, nullable: true })
  smsText: string | null;

  /**
   * Moderatsiyaga yuborilgan TO'LIQ matn (nom + matn + rad etish). Yuborishda
   * AYNAN shu ketadi — Eskiz tasdiqlagan matndan bir belgi farq qilsa rad.
   */
  @Column({ name: 'sms_full', type: 'varchar', length: 500, nullable: true })
  smsFull: string | null;

  /** `null` — yuborilmagan; `moderation` | `approved` | `rejected`. */
  @Column({ name: 'sms_moderation', type: 'varchar', length: 16, nullable: true })
  smsModeration: 'moderation' | 'approved' | 'rejected' | null;

  /** Eskiz qaytargan xom holat (masalan `reklama`) — tekshirish uchun. */
  @Column({ name: 'sms_moderation_raw', type: 'varchar', length: 32, nullable: true })
  smsModerationRaw: string | null;

  @Column({ name: 'sms_submitted_at', type: 'timestamptz', nullable: true })
  smsSubmittedAt: Date | null;

  /** Yuborish: `scheduled` → `sending` → `sent`; `cancelled` — sabab `sms_error` da. */
  @Column({ name: 'sms_status', type: 'varchar', length: 16, nullable: true })
  smsStatus: 'scheduled' | 'sending' | 'sent' | 'cancelled' | null;

  @Column({ name: 'sms_send_at', type: 'timestamptz', nullable: true })
  smsSendAt: Date | null;

  /** Eskiz `dispatch_id` — butun son (UUID emas), ketma-ketlikdan. */
  @Column({ name: 'sms_dispatch_id', type: 'int', nullable: true })
  smsDispatchId: number | null;

  @Column({ name: 'sms_started_at', type: 'timestamptz', nullable: true })
  smsStartedAt: Date | null;

  @Column({ name: 'sms_finished_at', type: 'timestamptz', nullable: true })
  smsFinishedAt: Date | null;

  @Column({ name: 'sms_total', type: 'int', default: 0 })
  smsTotal: number;

  /** Band qilingan summa (ustama bilan, so'm). */
  @Column({ name: 'sms_reserved', type: 'int', default: 0 })
  smsReserved: number;

  /** Yakuniy hisob: haqiqiy narx + ustama; `sms_settle_raw` — Eskiz xom javobi. */
  @Column({ name: 'sms_settled_at', type: 'timestamptz', nullable: true })
  smsSettledAt: Date | null;

  @Column({ name: 'sms_cost', type: 'int', nullable: true })
  smsCost: number | null;

  /** Eskiz `total-by-dispatch` xom javobi (JSON matn) — hisobni tekshirish uchun. */
  @Column({ name: 'sms_settle_raw', type: 'text', nullable: true })
  smsSettleRaw: string | null;

  @Column({ name: 'sms_error', type: 'varchar', length: 40, nullable: true })
  smsError: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;
}
