import type { AddonPricing } from '../common/utils/addon-pricing.util';
import type { OrderServiceAddon } from '../common/utils/service-addons.util';
import type { ExpectedItem } from '../common/utils/expected-items.util';
import type { ServicePriceRule } from '../common/utils/price-rules.util';
import type { TimeWindowKind } from '../common/utils/time-window.util';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import {
  OrderLifecycleStatus,
  OrderType,
  OrderDiscountType,
  OrderIntakeReason,
  OrderLogisticsMode,
  OrderFulfillmentMode,
} from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';
import { OrderItem } from './order-item.entity';
import { Payment } from './payment.entity';
import { User } from './user.entity';

@Entity('orders')
@Index(['companyId', 'orderNumber'], { unique: true })
// Issiq yo'llar — navbat/ro'yxat sahifalarining haqiqiy WHERE naqshlari.
// Nomlar migratsiyadagilar bilan bir xil bo'lishi SHART: aks holda
// `migration:generate` ularni o'chirib, qayta yaratmoqchi bo'ladi.
@Index('IDX_orders_company_status', ['companyId', 'status'])
@Index('IDX_orders_company_created', ['companyId', 'createdAt'])
@Index('IDX_orders_company_customer', ['companyId', 'customerId'])
@Index(
  'IDX_orders_company_driver_status',
  ['companyId', 'driverId', 'status'],
  { where: '"driver_id" IS NOT NULL' },
)
@Index(
  'IDX_orders_company_delivery_driver_status',
  ['companyId', 'deliveryDriverId', 'status'],
  { where: '"delivery_driver_id" IS NOT NULL' },
)
// Quyidagilar avvalgi migratsiyalarda yaratilgan, lekin entity'da
// e'lon qilinmagan edi (drift) — shu yerga ko'chirildi.
@Index('IDX_orders_company_promised_at', ['companyId', 'promisedAt'])
@Index('IDX_orders_company_fulfillment_mode', ['companyId', 'fulfillmentMode'])
@Index('IDX_orders_company_operator', ['companyId', 'operatorId'])
@Index('IDX_orders_company_urgent', ['companyId'], { where: '"is_urgent"' })
@Index('IDX_orders_on_site_washer_id', ['onSiteWasherId'])
export class Order extends BaseTenantEntity {
  @Column({ name: 'order_number', type: 'int' })
  orderNumber: number;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, (customer) => customer.orders, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  /**
   * Buyurtma ochilgan PAYTDAGI mijoz manbasi (`customers.source` nusxasi —
   * instagram / telegram / referral / manual). Mijoz kartasidagi manba
   * keyin o'zgarishi mumkin; kanal bo'yicha hisobot shu ustundan.
   */
  @Column({
    name: 'customer_source',
    type: 'varchar',
    length: 16,
    nullable: true,
  })
  customerSource: string | null;

  /**
   * Shu buyurtmaning manzili — mijoz kartasidagi asosiy manzildan ALOHIDA.
   * Bo‘sh = kartadagi manzil ishlatiladi. Bir mijoz uy/ish uchun turli
   * buyurtma bersa, har safar kartani o‘zgartirish shart emas.
   */
  @Column({ name: 'service_address', type: 'text', nullable: true })
  serviceAddress: string | null;

  @Column({
    name: 'service_address_details',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  serviceAddressDetails: string | null;

  @Column({
    name: 'service_location_lat',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  serviceLocationLat: string | null;

  @Column({
    name: 'service_location_lng',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  serviceLocationLng: string | null;

  /**
   * Nuqtani maydon xodimi (haydovchi) eshikda qo'ygan — TASDIQLANMAGAN:
   * navigatsiyada ishlaydi, tashrif tekshiruvida dalil emas. Operator
   * tasdiqlasa yoki o'zi saqlasa `null`.
   */
  @Column({ name: 'service_pin_unverified_by_id', type: 'uuid', nullable: true })
  servicePinUnverifiedById: string | null;

  /** Buyurtma nuqtasining manbasi (`pin-source.util.ts`); `search` — taxminiy. */
  @Column({ name: 'service_pin_source', type: 'varchar', length: 16, nullable: true })
  servicePinSource: string | null;

  @Column({ name: 'operator_id', type: 'uuid', nullable: true })
  operatorId: string | null;

  @ManyToOne(() => User, (user) => user.operatorOrders, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'operator_id' })
  operator: User | null;

  @Column({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId: string | null;

  @ManyToOne(() => User, (user) => user.driverOrders, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'driver_id' })
  driver: User | null;

  /**
   * Gilamni mijozdan OLGAN haydovchi — faqat gilam yo'lda boshqasiga o'tganda
   * to'ladi (mashina buzildi). `driver_id` u paytda gilam kimning mashinasida
   * ekanini aytadi, olib kelish haqi esa shu odamniki (egasi, 2026-12-29).
   */
  @Index('IDX_orders_pickup_collector', { where: '"pickup_collector_id" IS NOT NULL' })
  @Column({ name: 'pickup_collector_id', type: 'uuid', nullable: true })
  pickupCollectorId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'pickup_collector_id' })
  pickupCollector: User | null;

  @Column({ name: 'delivery_driver_id', type: 'uuid', nullable: true })
  deliveryDriverId: string | null;

  @ManyToOne(() => User, (user) => user.deliveryOrders, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'delivery_driver_id' })
  deliveryDriver: User | null;

  /** Sex yoki joyida yuvish. */
  @Column({
    name: 'fulfillment_mode',
    type: 'enum',
    enum: OrderFulfillmentMode,
    default: OrderFulfillmentMode.WORKSHOP,
  })
  fulfillmentMode: OrderFulfillmentMode;

  /** Joyida yuvuvchi (faqat fulfillment_mode = on_site). */
  @Column({ name: 'on_site_washer_id', type: 'uuid', nullable: true })
  onSiteWasherId: string | null;

  @ManyToOne(() => User, (user) => user.onSiteOrders, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'on_site_washer_id' })
  onSiteWasher: User | null;

  /** Joyida tashrif rejalashtirilgan vaqt. */
  @Column({
    name: 'on_site_scheduled_at',
    type: 'timestamptz',
    nullable: true,
  })
  onSiteScheduledAt: Date | null;

  /** Joyida yuvuvchi uchun izoh (manzil, qavat va h.k.). */
  @Column({ name: 'on_site_note', type: 'text', nullable: true })
  onSiteNote: string | null;

  @Column({
    type: 'enum',
    enum: OrderLifecycleStatus,
    default: OrderLifecycleStatus.PENDING,
  })
  status: OrderLifecycleStatus;

  /**
   * Buyurtma turi — mijozga beriladigan muddat (standart / tezkor).
   * Shoshilinchlik bu yerda emas: `isUrgent` alohida bayroq.
   *
   * **NULL — joyida yuvish**: u yerda tur tushunchasi yo'q (ish mijoz
   * manzilida, tashrif kuni boshlanib tugaydi). Soxta `standard` yozilsa
   * «Tezkor» filtri, navbat tartibi va hisobotlar joyida yuvishni ham
   * sex buyurtmasidek sanardi.
   */
  @Column({
    name: 'order_type',
    type: 'enum',
    enum: OrderType,
    nullable: true,
    default: OrderType.STANDARD,
  })
  orderType: OrderType | null;

  /**
   * Shoshilinch — dispetcherlik bayrog'i: «hamma ishni qo'yib, shuni qiling».
   * Turdan MUSTAQIL: standart buyurtma ham shoshilinchga olinadi. Navbatda
   * (ish kartalari va ro'yxatlar) eng tepada turadi.
   */
  @Column({ name: 'is_urgent', type: 'boolean', default: false })
  isUrgent: boolean;

  /** Shoshilinchga olish sababi — majburiy (nizoda dalil). */
  @Column({ name: 'urgent_reason', type: 'varchar', length: 500, nullable: true })
  urgentReason: string | null;

  /** Shoshilinchga olingan vaqt (bayroq o'chsa tozalanadi). */
  @Column({ name: 'urgent_marked_at', type: 'timestamptz', nullable: true })
  urgentMarkedAt: Date | null;

  /** Shoshilinchga olgan xodim. */
  @Column({ name: 'urgent_marked_by_id', type: 'uuid', nullable: true })
  urgentMarkedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'urgent_marked_by_id' })
  urgentMarkedBy: User | null;

  /**
   * TAYYOR BO'LISH MUDDATI — gilam shu paytgacha qadoqlanib tayyor bo'lishi
   * kerak (ekranda «Tayyor bo'lish muddati»; ustun nomi tarixiy). Topshirish
   * muddati EMAS: buyurtma tayyor bo'lgach (`readyAt`) muddat bajarilgan,
   * keyingi kechikish — yetkazish rejasi (`deliveryScheduledAt`) haqida.
   *
   * Odatda AVTOMATIK: buyum qo'lga tekkan kundan (`pickedUpAt`) turga mos
   * kun qo'shiladi (`common/utils/promise-deadline.util.ts`).
   *
   * Joyida yuvishda hisoblanmaydi — u AYNAN `onSiteScheduledAt` (tashrif
   * vaqti) ning ko'zgusi va qo'lda kiritilmaydi.
   */
  @Column({ name: 'promised_at', type: 'timestamptz', nullable: true })
  promisedAt: Date | null;

  /**
   * Muddat KEYINGA ko'chirilgan bo'lsa — birinchi muddat; ko'chirilmagan bo'lsa
   * `null`. Navbat va «kechikkan» yangi muddat bilan ishlaydi, «vaqtida» ulushi
   * esa shu bilan o'lchanadi: aks holda muddatni surish kechikishni hisobotdan
   * o'chirib yuborardi. Qoida — `originalPromiseAfterEdit`.
   */
  @Column({ name: 'original_promised_at', type: 'timestamptz', nullable: true })
  originalPromisedAt: Date | null;

  /**
   * Buyurtma TAYYOR bo'lgan payt — hamma tirik buyum qadoqlangan yoki undan
   * keyingi bosqichda. Qayta yuvishga qaytsa tozalanadi. Qoida —
   * `common/utils/order-ready.util.ts` (`nextReadyAt`), yozuvchi —
   * `syncOrderStatus`. Faqat sex oqimida.
   */
  @Column({ name: 'ready_at', type: 'timestamptz', nullable: true })
  readyAt: Date | null;

  /**
   * Va'da qo'lda kiritilganmi. `true` bo'lsa avtomatik qayta hisoblash uni
   * BOSMAYDI — operator mijoz bilan boshqa sanaga kelishgan bo'lishi mumkin.
   */
  @Column({ name: 'promise_manual', type: 'boolean', default: false })
  promiseManual: boolean;

  /** Olib kelish: haydovchi yoki mijoz o‘zi. */
  @Column({
    name: 'pickup_mode',
    type: 'enum',
    enum: OrderLogisticsMode,
    default: OrderLogisticsMode.DRIVER,
  })
  pickupMode: OrderLogisticsMode;

  /** Yetkazish: haydovchi yoki mijoz o‘zi. */
  @Column({
    name: 'delivery_mode',
    type: 'enum',
    enum: OrderLogisticsMode,
    default: OrderLogisticsMode.DRIVER,
  })
  deliveryMode: OrderLogisticsMode;

  /**
   * Buyurtma hozir sexga qabul qilinishi kutilayotgan bo'lsa (PENDING_INTAKE),
   * qaysi sababdan kelgani. Qabuldan keyin marshrutni belgilaydi. Aks holda null.
   */
  @Column({
    name: 'intake_reason',
    type: 'enum',
    enum: OrderIntakeReason,
    nullable: true,
  })
  intakeReason: OrderIntakeReason | null;

  /**
   * Haydovchi qaytarishda tanlagan taqdir (storage | rewash | reschedule).
   * Qabulda oldindan tanlangan bo'ladi; admin o'zgartira oladi. Null = haydovchi
   * bilmagan, admin hal qiladi. Qabuldan keyin tozalanadi.
   */
  @Column({
    name: 'intake_disposition',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  intakeDisposition: string | null;

  /**
   * Olib kelish uchun kelishilgan vaqt ORALIG'INING BOSHI. Oraliq oxiri va
   * mijoz nima degani (`kun davomida`, `… gacha`) yonidagi ustunlarda —
   * `common/utils/time-window.util.ts`. Kechikish OXIRIDAN sanaladi.
   */
  @Column({ name: 'pickup_scheduled_at', type: 'timestamptz', nullable: true })
  pickupScheduledAt: Date | null;

  @Column({ name: 'pickup_window_end', type: 'timestamptz', nullable: true })
  pickupWindowEnd: Date | null;

  /** `TimeWindowKind`; bo'sh = aniq vaqt (eski yozuv). */
  @Column({ name: 'pickup_window_kind', type: 'varchar', length: 8, nullable: true })
  pickupWindowKind: TimeWindowKind | null;

  /** Yetkazish oralig'ining boshi — `pickup*` bilan bir xil model. */
  @Column({
    name: 'delivery_scheduled_at',
    type: 'timestamptz',
    nullable: true,
  })
  deliveryScheduledAt: Date | null;

  @Column({ name: 'delivery_window_end', type: 'timestamptz', nullable: true })
  deliveryWindowEnd: Date | null;

  @Column({ name: 'delivery_window_kind', type: 'varchar', length: 8, nullable: true })
  deliveryWindowKind: TimeWindowKind | null;

  /** Haydovchi buyurtmani olib kelgan (pickup qayd etilgan) vaqt. */
  @Column({ name: 'picked_up_at', type: 'timestamptz', nullable: true })
  pickedUpAt: Date | null;

  /** Buyurtma mijozga yetkazib bo'lingan vaqt. */
  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;

  /**
   * Topshirishda xodim belgisi: `ok` — «Hammasi joyida», `objection` —
   * «Mijoz e'tiroz bildirdi». Sifat qo'ng'irog'i va bot bahosini YOPMAYDI —
   * bu xodimning so'zi, mijozniki emas (rahbar bilan kelishilgan, 2026-11-22).
   */
  @Column({ name: 'handover_check', type: 'varchar', length: 16, nullable: true })
  handoverCheck: 'ok' | 'objection' | null;

  @Column({ name: 'handover_check_by_id', type: 'uuid', nullable: true })
  handoverCheckById: string | null;

  @Column({ name: 'handover_check_at', type: 'timestamptz', nullable: true })
  handoverCheckAt: Date | null;

  /** Buyurtma yakuniy COMPLETED holatiga o'tgan vaqt. */
  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  /** Olib kelish: haydovchi yo'lga chiqqan vaqt. */
  @Column({ name: 'pickup_en_route_at', type: 'timestamptz', nullable: true })
  pickupEnRouteAt: Date | null;

  /** Olib kelish: gilamlar mashinaga solingan (sexga hali topshirilmagan). */
  @Column({ name: 'pickup_in_van_at', type: 'timestamptz', nullable: true })
  pickupInVanAt: Date | null;

  /** Shartnoma imzolanmadi (sozlama majburiy qilgan bo'lsa ham) — kim, qachon, nega. */
  @Column({ name: 'contract_skipped_at', type: 'timestamptz', nullable: true })
  contractSkippedAt: Date | null;

  @Column({ name: 'contract_skip_reason', type: 'varchar', length: 255, nullable: true })
  contractSkipReason: string | null;

  @Column({ name: 'contract_skipped_by_id', type: 'uuid', nullable: true })
  contractSkippedById: string | null;

  /** Yetkazish: haydovchi yo'lga chiqqan vaqt. */
  @Column({ name: 'delivery_en_route_at', type: 'timestamptz', nullable: true })
  deliveryEnRouteAt: Date | null;

  /**
   * Sexdan jismonan berib yuborilgan vaqt (ikkala tomon tasdiqlagach).
   * Bo‘sh bo‘lsa haydovchi «Yo‘lga chiqdim» / mijoz «olib ketdi» qila olmaydi.
   */
  @Column({
    name: 'workshop_released_at',
    type: 'timestamptz',
    nullable: true,
  })
  workshopReleasedAt: Date | null;

  /**
   * Yetkazish reysidagi manzil tartibi (1 = birinchi). Sexdan olingach
   * avtomatik qo‘yiladi; haydovchi «Mashinada»da o‘zgartiradi. NULL —
   * hali tartiblanmagan yoki yetkazib bo‘lingan.
   */
  @Column({ name: 'delivery_stop_rank', type: 'int', nullable: true })
  deliveryStopRank: number | null;

  /**
   * Olib kelish reysidagi o'rin (1 = birinchi) — haydovchi «Menda»da
   * qo'yadi yoki «Optimal tartib» bilan oladi. NULL — tartiblanmagan
   * (ro'yxat navbat bo'yicha). Haydovchi almashsa tozalanadi.
   */
  @Column({ name: 'pickup_stop_rank', type: 'int', nullable: true })
  pickupStopRank: number | null;

  /**
   * Olib kelishni KIM bergan (`AssignSource`): `manual` — dispetcher
   * biriktirgan (tizim ham, haydovchi ham tegmaydi), `auto` — tizim
   * taqsimlagan, `claim` — haydovchi o'zi olgan. Bo'sh + haydovchi bor =
   * eski yozuv, dispetcherniki deb o'qiladi (`effectiveAssignSource`).
   */
  @Column({ name: 'pickup_assign_source', type: 'varchar', length: 8, nullable: true })
  pickupAssignSource: string | null;

  @Column({ name: 'delivery_assign_source', type: 'varchar', length: 8, nullable: true })
  deliveryAssignSource: string | null;

  /**
   * Avtomatik taqsimlash bu buyurtmani NEGA bera olmadi (`DispatchBlock`) —
   * navbatda dispetcherga ko'rinadi. Haydovchi olgach tozalanadi.
   */
  @Column({ name: 'dispatch_block', type: 'varchar', length: 24, nullable: true })
  dispatchBlock: string | null;

  /**
   * Mijoz topilmadi (haydovchi «Bajarilmadi»). Yangi vaqt kelishilguncha yoki
   * dispetcher biriktirguncha buyurtma haydovchilar navbatida turmaydi.
   */
  @Column({ name: 'visit_failed_at', type: 'timestamptz', nullable: true })
  visitFailedAt: Date | null;

  @Column({ name: 'visit_failed_reason', type: 'varchar', length: 24, nullable: true })
  visitFailedReason: string | null;

  @Column({ name: 'dispatch_checked_at', type: 'timestamptz', nullable: true })
  dispatchCheckedAt: Date | null;

  /** Dual yakunlagan oxirgi tomon (sex yoki haydovchi). */
  @Column({ name: 'workshop_released_by_id', type: 'uuid', nullable: true })
  workshopReleasedById: string | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'workshop_released_by_id' })
  workshopReleasedBy: User | null;

  /** Sex berib yubordi — dualning staff tomoni. */
  @Column({
    name: 'workshop_dispatch_staff_at',
    type: 'timestamptz',
    nullable: true,
  })
  workshopDispatchStaffAt: Date | null;

  @Column({ name: 'workshop_dispatch_staff_by_id', type: 'uuid', nullable: true })
  workshopDispatchStaffById: string | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'workshop_dispatch_staff_by_id' })
  workshopDispatchStaffBy: User | null;

  /** Haydovchi qabul qildi — dualning driver tomoni. */
  @Column({
    name: 'workshop_dispatch_driver_at',
    type: 'timestamptz',
    nullable: true,
  })
  workshopDispatchDriverAt: Date | null;

  @Column({
    name: 'workshop_dispatch_driver_by_id',
    type: 'uuid',
    nullable: true,
  })
  workshopDispatchDriverById: string | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'workshop_dispatch_driver_by_id' })
  workshopDispatchDriverBy: User | null;

  /** Olib kelish haydovchisi tayinlangan vaqt. */
  @Column({
    name: 'pickup_driver_assigned_at',
    type: 'timestamptz',
    nullable: true,
  })
  pickupDriverAssignedAt: Date | null;

  /** Yetkazish haydovchisi tayinlangan vaqt. */
  @Column({
    name: 'delivery_driver_assigned_at',
    type: 'timestamptz',
    nullable: true,
  })
  deliveryDriverAssignedAt: Date | null;

  @Column({ name: 'delivery_notes', type: 'text', nullable: true })
  deliveryNotes: string | null;

  /** Pickup (olib kelish) haqi qaysi payrollda to'langan — ikki marta to'lanmaydi. */
  @Column({ name: 'pickup_payroll_id', type: 'uuid', nullable: true })
  pickupPayrollId: string | null;

  /** Delivery (yetkazish) haqi qaysi payrollda to'langan. */
  @Column({ name: 'delivery_payroll_id', type: 'uuid', nullable: true })
  deliveryPayrollId: string | null;

  /**
   * Safar summasi qaysi varaqada muhrlangan — foizdan ALOHIDA: safar
   * summasi safar kuni, foiz esa buyurtma yopilgan kuni hisobga tushadi va
   * ular turli varaqalarga to'g'ri kelishi mumkin.
   */
  @Column({ name: 'pickup_fee_payroll_id', type: 'uuid', nullable: true })
  pickupFeePayrollId: string | null;

  @Column({ name: 'delivery_fee_payroll_id', type: 'uuid', nullable: true })
  deliveryFeePayrollId: string | null;

  /** Operator komissiyasi/bonusi qaysi payrollda to'langan. */
  @Column({ name: 'operator_payroll_id', type: 'uuid', nullable: true })
  operatorPayrollId: string | null;

  /**
   * Buyurtma yaratilgandagi operator foizi / buyurtma haqi / minimal summa.
   * Keyin sozlama o'zgarsa ham shu qiymatlar bilan hisoblanadi.
   */
  @Column({
    name: 'operator_commission_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    nullable: true,
  })
  operatorCommissionPercent: string | null;

  @Column({
    name: 'operator_per_order',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  operatorPerOrder: string | null;

  @Column({
    name: 'operator_min_order_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  operatorMinOrderAmount: string | null;

  /**
   * Olib kelish yakunlangandagi haydovchi foizi (picked_up_at paytida).
   * null = hali olinmagan yoki mijoz o‘zi olib kelgan.
   */
  @Column({
    name: 'driver_pickup_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    nullable: true,
  })
  driverPickupPercent: string | null;

  /**
   * Yetkazish yakunlangandagi haydovchi foizi (delivered_at paytida).
   */
  @Column({
    name: 'driver_delivery_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    nullable: true,
  })
  driverDeliveryPercent: string | null;

  /**
   * Safar summasi snapshot'i — haydovchi gilamni OLGAN paytdagi tarif
   * (`completePickup`). Tarif keyin o'zgarsa ham o'tgan safar puli
   * o'zgarmaydi (sex ishidagi `work_log.unit_rate` kabi). Topshirish bekor
   * qilinsa tozalanadi — safar sanalmaydi.
   */
  @Column({
    name: 'driver_pickup_fee',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  driverPickupFee: string | null;

  /** Yetkazish safari summasi snapshot'i (`completeDelivery` paytida). */
  @Column({
    name: 'driver_delivery_fee',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  driverDeliveryFee: string | null;

  /**
   * Olib kelish haydovchisi uchun izoh (manzilga qanday borish, mijoz haqida va h.k.).
   * Faqat haydovchi va buyurtma tafsilotida ko'rinadi — yuvuvchi/qadoqlovchida emas.
   */
  @Column({ name: 'driver_note', type: 'text', nullable: true })
  driverNote: string | null;

  /** Buyurtmani bekor qilish turi (hisobot uchun). */
  @Column({
    name: 'cancel_reason_category',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  cancelReasonCategory: string | null;

  /** Buyurtmani bekor qilish sababi / izoh. */
  @Column({ name: 'cancel_reason', type: 'text', nullable: true })
  cancelReason: string | null;

  /** Bekor qilingan paytdagi holat (cancelled ga o‘tishdan oldin). */
  @Column({
    name: 'cancelled_from_status',
    type: 'varchar',
    length: 40,
    nullable: true,
  })
  cancelledFromStatus: string | null;

  /** Bekor qilingan vaqt. */
  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  /** Bekor qilgan foydalanuvchi. */
  @Column({ name: 'cancelled_by_id', type: 'uuid', nullable: true })
  cancelledById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cancelled_by_id' })
  cancelledBy: User | null;

  /**
   * Sexdagi joy — qabulda kiritiladi (buyurtma darajasida, chunki haydovchi
   * bir bog'lamni bir joyga qo'yadi). Rejimi korxona sozlamasidan:
   * `field_rules.intake_location` (o'chirilgan / ixtiyoriy / majburiy).
   */
  @Column({
    name: 'intake_location',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  intakeLocation: string | null;

  /** Skladdagi joy/seksiya (masalan "A-3"). Qadoqlovchi kiritadi. */
  @Column({
    name: 'warehouse_location',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  warehouseLocation: string | null;

  /** Buyurtma skladga jismonan joylashtirilgan vaqt (qadoqlovchi tasdiqlagan). */
  @Column({ name: 'stored_at', type: 'timestamptz', nullable: true })
  storedAt: Date | null;

  /** Skladga qo'yish sababi (mijoz ta'mir qilyapti va h.k.). */
  @Column({ name: 'storage_reason', type: 'text', nullable: true })
  storageReason: string | null;

  /** Mijoz aytgan taxminiy olib berish sanasi (eslatma uchun). */
  @Column({
    name: 'expected_retrieval_at',
    type: 'timestamptz',
    nullable: true,
  })
  expectedRetrievalAt: Date | null;

  /** Skladga joylashtirgan qadoqlovchi. */
  /**
   * Haydovchi buyurtmani sexga QAYTARDIM deb belgilagan vaqt.
   *
   * Sex hali TASDIQLAMAGAN: gilam mashinada bo'lishi mumkin. Shu maydon
   * to'lgan bo'lsa buyurtma haydovchining ro'yxatida «sex tasdiqlashini
   * kutmoqda» bo'lib turadi va u bekor qila oladi. Qabul tasdiqlanganda
   * tozalanadi va haydovchi uziladi.
   */
  @Column({ name: 'return_handed_at', type: 'timestamptz', nullable: true })
  returnHandedAt: Date | null;

  @Column({ name: 'return_handed_by_id', type: 'uuid', nullable: true })
  returnHandedById: string | null;

  /**
   * Buyum sexdan chiqqanda OMBORNING qaysi joyidan olingani.
   *
   * `warehouse_location` chiqishda tozalanadi (buyum u yerda yo'q), lekin
   * qaytganda «oldingi joyga qaytaramizmi?» deb so'rash uchun oxirgi joy
   * kerak. Faqat BIR qadamga xizmat qiladi: qabul tasdiqlangach tozalanadi.
   */
  @Column({
    name: 'previous_warehouse_location',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  previousWarehouseLocation: string | null;

  @Column({ name: 'stored_by_id', type: 'uuid', nullable: true })
  storedById: string | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'stored_by_id' })
  storedBy: User | null;

  @Column({
    name: 'subtotal_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  subtotalAmount: string;

  @Column({
    name: 'total_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  totalAmount: string;

  @Column({
    name: 'paid_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  paidAmount: string;

  /**
   * Buyurtma bo'yicha jami "kechib yuborilgan" (write-off) summa.
   * Qarzga ham, daromadga ham qo'shilmaydi; qarz hisobidan ayiriladi.
   */
  @Column({
    name: 'waived_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  waivedAmount: string;

  /**
   * Mijozning botdagi bahosi (1–5) — buyurtma yopilgach so'raladi.
   * Faqat BIR MARTA qo'yiladi; izoh past bahoda so'raladi.
   */
  @Column({ name: 'customer_rating', type: 'smallint', nullable: true })
  customerRating: number | null;

  @Column({ name: 'customer_rating_comment', type: 'text', nullable: true })
  customerRatingComment: string | null;

  /** Past baho sababi (`RATING_REASONS` kodi) — botdagi tayyor tugmadan. */
  @Column({ name: 'customer_rating_reason', type: 'varchar', length: 32, nullable: true })
  customerRatingReason: string | null;

  /** Past bahoda mijoz botda ko'rsatgan muammoli buyum(lar). */
  @Column({ name: 'customer_rating_item_ids', type: 'jsonb', nullable: true })
  customerRatingItemIds: string[] | null;

  @Column({ name: 'customer_rated_at', type: 'timestamptz', nullable: true })
  customerRatedAt: Date | null;

  /** Oxirgi kechish izohi (to'liq tarix order_activity_logs da). */
  @Column({ name: 'waive_reason', type: 'text', nullable: true })
  waiveReason: string | null;

  @Column({
    name: 'discount_type',
    type: 'enum',
    enum: OrderDiscountType,
    default: OrderDiscountType.NONE,
  })
  discountType: OrderDiscountType;

  @Column({
    name: 'discount_percent',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 0,
  })
  discountPercent: string;

  @Column({
    name: 'discount_value',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  discountValue: string;

  /**
   * Amalda qo'llangan aksiya chegirmasi (`computeOrderTotals`). Qo'lda
   * chegirma katta bo'lsa — 0 (qo'shilmaydi, kattasi qo'llanadi).
   */
  @Column({
    name: 'promo_discount_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  promoDiscountAmount: string;

  /**
   * Aksiyasiz jami (faqat qo'lda chegirma bilan) — xodim foizining bazasi
   * (`orderPayBase`). Ishlar alohida hisoblansa — ishsiz (`OrderTotals.payBase`). Bo'sh = eski buyurtma, aksiya bo'lmagan davr.
   */
  @Column({
    name: 'pre_promo_total',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  prePromoTotal: string | null;

  /**
   * Shu buyurtmaga ishlatilgan bonus (`modules/bonus/order-bonus.ts`).
   * `total_amount` dan ALLAQACHON ayrilgan; xodim foizi `pre_promo_total`
   * dan — bonusni kompaniya ko'taradi.
   */
  @Column({
    name: 'bonus_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  bonusAmount: string;

  /** Mijoz Kabinetda «bonusni ishlatma» degan. */
  @Column({ name: 'bonus_opt_out', type: 'boolean', default: false })
  bonusOptOut: boolean;

  /**
   * HOZIR amaldagi kelishilgan narxlar — `service_price_rules` dan
   * `resolvePriceRules` chiqaradi (qayta hisoblashda). Qo'lda yozilmaydi.
   * Narx hisoblaydigan hamma joy shuni o'qiydi.
   */
  @Column({ name: 'service_price_overrides', type: 'jsonb', nullable: true })
  servicePriceOverrides: { serviceId: string; unitPrice: string }[] | null;

  /**
   * Operator kelishgan narx QOIDALARI — shartli bo'lishi mumkin
   * («50 m² dan — 11 000»). Batafsil: `common/utils/price-rules.util.ts`.
   */
  @Column({ name: 'service_price_rules', type: 'jsonb', nullable: true })
  servicePriceRules: ServicePriceRule[] | null;

  /**
   * Kelishilgan qo'shimcha xizmatlar, xizmat bo'yicha — nomi va narxi bilan
   * muzlatilgan. Buyum yozilganda birlik narxiga kiradi
   * (`common/utils/service-addons.util.ts`).
   */
  @Column({ name: 'service_addons', type: 'jsonb', nullable: true })
  serviceAddons: OrderServiceAddon[] | null;

  /**
   * Qo'shimcha ishlar hisobi — buyurtma ochilgan paytdagi korxona tanlovi.
   * NULL — «yuvish narxining ichida» (`common/utils/addon-pricing.util.ts`).
   */
  @Column({ name: 'addon_pricing', type: 'jsonb', nullable: true })
  addonPricing: AddonPricing | null;

  /**
   * O'z qatorida turgan ishlar puli (`itemWorksAmount`), `subtotal_amount`
   * ICHIDA. Foizli chegirma bazasi — `discountBaseOf`.
   */
  @Column({
    name: 'addons_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  addonsAmount: string;

  /**
   * Safar haqining (`driver_*_fee`) ICHIDAGI uydagi ish haqi — faqat tushuntirish
   * uchun, alohida qo'shilmaydi.
   */
  @Column({ name: 'driver_work_pay', type: 'jsonb', nullable: true })
  driverWorkPay: Partial<
    Record<'pickup' | 'delivery', { amount: number; names: string[] }>
  > | null;

  @Column({ name: 'parent_order_id', type: 'uuid', nullable: true })
  parentOrderId: string | null;

  @ManyToOne(() => Order, (order) => order.subOrders, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'parent_order_id' })
  parentOrder: Order | null;

  @OneToMany(() => Order, (order) => order.parentOrder)
  subOrders: Order[];

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /**
   * Mijoz aytgan taxminiy buyumlar; `null` — aytmagan. Haqiqiy buyum emas
   * (`common/utils/expected-items.util.ts`).
   */
  @Column({ name: 'expected_items', type: 'jsonb', nullable: true })
  expectedItems: ExpectedItem[] | null;

  @OneToMany(() => OrderItem, (item) => item.order)
  items: OrderItem[];

  @OneToMany(() => Payment, (payment) => payment.order)
  payments: Payment[];
}
