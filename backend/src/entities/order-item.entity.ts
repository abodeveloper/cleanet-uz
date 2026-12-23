import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { OrderLifecycleStatus } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';
import { Service } from './service.entity';
import { User } from './user.entity';
import type { OrderServiceAddon } from '../common/utils/service-addons.util';
import { OrderItemWasher } from './order-item-washer.entity';
import { OrderItemPackager } from './order-item-packager.entity';

/** Kim va qachon skanerladi. Eski yozuvlar — faqat vaqt matni (15 daqiqa yashaydi). */
export type LabelProof = string | { at: string; by: string };
export type LabelProofs = Record<string, LabelProof>;

@Entity('order_items')
@Index(['companyId', 'shortId'], { unique: true })
@Index('UQ_order_items_label_code', ['companyId', 'labelCode'], {
  unique: true,
  where: 'label_code IS NOT NULL',
})
// FK ustuni Postgres'da avtomatik indekslanmaydi — `relations: ['items']` va
// `NOT EXISTS (... FROM order_items ...)` shu indeksga tayanadi.
@Index('IDX_order_items_order', ['orderId'])
// Sex navbati (yuvuvchi / qadoqlovchi ro'yxatlari).
@Index('IDX_order_items_company_status', ['companyId', 'itemStatus'])
export class OrderItem extends BaseTenantEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @ManyToOne(() => Service, (service) => service.orderItems, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'service_id' })
  service: Service;

  @Column({ name: 'short_id', length: 50 })
  shortId: string;

  /**
   * Yorliq kodi. `select: false` — ekranlarga tushmasin: kodni faqat yorliqni
   * ko'rgan odam bilishi kerak (`item-label-rules.ts`).
   */
  @Column({ name: 'label_code', type: 'varchar', length: 12, nullable: true, select: false })
  labelCode: string | null;

  @Column({ name: 'label_printed_at', type: 'timestamptz', nullable: true })
  labelPrintedAt: Date | null;

  /**
   * Shu buyumning qo'shimcha ishlari (nomi, narxi muzlatilgan). NULL —
   * buyurtma kelishuviga ergashadi (`order.serviceAddons`, eski yo'l).
   * O'qish — `itemAddonsOf`; narxga ta'siri — `resolveItemUnitPrice`.
   */
  @Column({ type: 'jsonb', nullable: true })
  addons: OrderServiceAddon[] | null;

  /** Shu qabulda skanerlandi. Qabul tasdiqlangach tozalanadi. */
  @Column({ name: 'intake_scanned_at', type: 'timestamptz', nullable: true })
  intakeScannedAt: Date | null;

  /** Haydovchi yorliqni mijoz uyida yopishtirib skanerladi. */
  @Column({ name: 'pickup_scanned_at', type: 'timestamptz', nullable: true })
  pickupScannedAt: Date | null;

  /**
   * Bosqich isbotlari: `{ dispatch: { at, by }, load: { at, by } }`. Har bosqich alohida —
   * qo'lma-qo'l o'tishda ikki tomon ham skanerlaydi va bir-birini bosmaydi.
   */
  @Column({ name: 'label_proofs', type: 'jsonb', default: {} })
  labelProofs: LabelProofs;

  /** Qadoqqa yakuniy yorliq yopishtirildi. Yorliq kodi shu bilan yangilanadi. */
  @Column({ name: 'final_label_at', type: 'timestamptz', nullable: true })
  finalLabelAt: Date | null;

  /** Printer ishlamadi: marker bilan belgilandi, yorliq sexda chiqadi. */
  @Column({ name: 'label_skipped_at', type: 'timestamptz', nullable: true })
  labelSkippedAt: Date | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  width: string | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  length: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  area: string | null;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({
    name: 'unit_price',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  unitPrice: string | null;

  @Column({
    name: 'item_status',
    type: 'enum',
    enum: OrderLifecycleStatus,
    default: OrderLifecycleStatus.PENDING,
  })
  itemStatus: OrderLifecycleStatus;

  /** Asosiy (birinchi boshlagan) yuvuvchi. Barcha yuvuvchilar `washers` da. */
  @Column({ name: 'worker_id', type: 'uuid', nullable: true })
  workerId: string | null;

  @ManyToOne(() => User, (user) => user.washedItems, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'worker_id' })
  worker: User | null;

  @OneToMany(() => OrderItemWasher, (washer) => washer.orderItem)
  washers: OrderItemWasher[];

  @Column({ name: 'packager_id', type: 'uuid', nullable: true })
  packagerId: string | null;

  @ManyToOne(() => User, (user) => user.packagedItems, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'packager_id' })
  packager: User | null;

  @OneToMany(() => OrderItemPackager, (packager) => packager.orderItem)
  packagers: OrderItemPackager[];

  @Column({ name: 'rack_number', type: 'varchar', length: 50, nullable: true })
  rackNumber: string | null;

  /**
   * Sexdagi joy, bo'limlarga bo'lingan qabulda (gilam Rotor yonida, parda
   * boshqa joyda). Bo'sh — buyurtmaning `intakeLocation`'i amal qiladi:
   * har doim `intakePlaceOf` orqali o'qing.
   */
  @Column({
    name: 'intake_location',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  intakeLocation: string | null;

  /**
   * Quritish joyi va javon QAYSI HUDUDDA (`common/settings/place-areas.ts`):
   * ikki hududda ham «A» bo'lishi mumkin. Bo'sh — «Umumiy» hudud.
   */
  @Column({ name: 'drying_area_id', type: 'varchar', length: 64, nullable: true })
  dryingAreaId: string | null;

  /** Sexdagi qabul joyi hududi (`intakeLocation` bilan birga). */
  @Column({ name: 'intake_area_id', type: 'varchar', length: 64, nullable: true })
  intakeAreaId: string | null;

  @Column({ name: 'rack_area_id', type: 'varchar', length: 64, nullable: true })
  rackAreaId: string | null;

  /** Quritish joyi — yuvish yakunida (`field_rules.drying_location`). */
  @Column({
    name: 'drying_location',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  dryingLocation: string | null;

  @Column({ name: 'is_rewash', default: false })
  isRewash: boolean;

  /** Qayta yuvishga qaytargan foydalanuvchi (qadoqlovchi yoki haydovchi). */
  @Column({ name: 'rewash_requested_by_id', type: 'uuid', nullable: true })
  rewashRequestedById: string | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'rewash_requested_by_id' })
  rewashRequestedBy: User | null;

  /** Qaytargan foydalanuvchi roli (banner matni uchun: packager | driver). */
  @Column({
    name: 'rewash_requested_by_role',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  rewashRequestedByRole: string | null;

  /**
   * Qayta yuvish asosiy kategoriyasi (chart uchun).
   * Izoh `rewash_reason` da qoladi.
   */
  @Column({
    name: 'rewash_category',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  rewashCategory: string | null;

  /** Qo‘shimcha kategoriyalar (0–2), asosiydan tashqari. */
  @Column({
    name: 'rewash_extra_categories',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  rewashExtraCategories: string[];

  /**
   * Qayta yuvish sababi (yuvish sifatiga nisbatan shikoyat: "dog' ketmagan" va h.k.).
   * Intake `defectNote` (olib kelishdagi mavjud nuqson) dan ALOHIDA — chalkashtirmaslik uchun.
   */
  @Column({ name: 'rewash_reason', type: 'text', nullable: true })
  rewashReason: string | null;

  /** Qayta yuvish sababi rasmlari (sifat muammosi dalili). Intake `defectPhotos` dan alohida. */
  @Column({
    name: 'rewash_photos',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  rewashPhotos: string[];

  @Column({ name: 'kpi_counted', default: false })
  kpiCounted: boolean;

  @Column({ name: 'evidence_url', type: 'text', nullable: true })
  evidenceUrl: string | null;

  @Column({ name: 'evidence_note', type: 'text', nullable: true })
  evidenceNote: string | null;

  /** Olib kelishda haydovchi qayd etgan nuqson rasmlari (ko'p). */
  @Column({
    name: 'defect_photos',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  defectPhotos: string[];

  /** Nuqson izohi (haydovchi). */
  @Column({ name: 'defect_note', type: 'text', nullable: true })
  defectNote: string | null;

  /** Buyum yuvib bo'lingan vaqt (yuvuvchi "Bajarilgan" ro'yxati saralanadi). */
  /**
   * Yo'qolish tafsilotlari. Alohida maydonlar — chunki `LOST` qaytarilishi
   * mumkin (gilam omborda boshqa joydan chiqib qolsa) va o'shanda buyum
   * `lost_from_status` orqali AYNAN oldingi bosqichiga tiklanadi.
   */
  @Column({
    name: 'lost_from_status',
    type: 'enum',
    enum: OrderLifecycleStatus,
    nullable: true,
  })
  lostFromStatus: OrderLifecycleStatus | null;

  @Column({ name: 'lost_reason', type: 'text', nullable: true })
  lostReason: string | null;

  @Column({ name: 'lost_at', type: 'timestamptz', nullable: true })
  lostAt: Date | null;

  @Column({ name: 'lost_by_id', type: 'uuid', nullable: true })
  lostById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'lost_by_id' })
  lostBy: User | null;

  /** Buyum bekor qilinganda — sabab (majburiy) va kim/qachon. */
  @Column({ name: 'cancel_reason', type: 'text', nullable: true })
  cancelReason: string | null;

  @Column({
    name: 'cancelled_from_status',
    type: 'enum',
    enum: OrderLifecycleStatus,
    nullable: true,
  })
  cancelledFromStatus: OrderLifecycleStatus | null;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'cancelled_by_id', type: 'uuid', nullable: true })
  cancelledById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cancelled_by_id' })
  cancelledBy: User | null;

  @Column({ name: 'washed_at', type: 'timestamptz', nullable: true })
  washedAt: Date | null;

  /**
   * Qachon quriydi — yuvish yakunida bo'lim quritish vaqtidan (bo'lmasa
   * korxonanikidan) muzlatiladi; quritish yo'q bo'lsa `washedAt` ning o'zi.
   * Bo'sh — eski yozuv: korxona `drying_hours` amal qiladi (`dryReadyAtOf`).
   */
  @Column({ name: 'dry_ready_at', type: 'timestamptz', nullable: true })
  dryReadyAt: Date | null;

  /** Buyum qadoqlab bo'lingan vaqt (qadoqlovchi "Bajarilgan" ro'yxati saralanadi). */
  @Column({ name: 'packaged_at', type: 'timestamptz', nullable: true })
  packagedAt: Date | null;

  /** Navbatga tushgan vaqt (QUEUED). */
  @Column({ name: 'queued_at', type: 'timestamptz', nullable: true })
  queuedAt: Date | null;

  /** Yuvish boshlangan vaqt. */
  @Column({ name: 'washing_started_at', type: 'timestamptz', nullable: true })
  washingStartedAt: Date | null;

  /** Qadoqlash boshlangan vaqt. */
  @Column({ name: 'packaging_started_at', type: 'timestamptz', nullable: true })
  packagingStartedAt: Date | null;
}
