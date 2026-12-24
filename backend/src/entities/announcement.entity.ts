import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Article } from './article.entity';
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
@Index('UQ_announcements_article', ['articleId'], { unique: true, where: '"article_id" IS NOT NULL' })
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

  /**
   * Bu qator — MAQOLANING bot xabari, e'lon emas: faqat navbat uchun. E'lonlar
   * ro'yxatida, Kabinetda va AI'da ko'rinmaydi (`article_id IS NULL`).
   */
  @Column({ name: 'article_id', type: 'uuid', nullable: true })
  articleId: string | null;

  @ManyToOne(() => Article, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'article_id', foreignKeyConstraintName: 'FK_announcements_article' })
  article?: Article | null;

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

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;
}
