import { LABEL_PROOF_STEPS, type LabelProofStep } from '../item-label-rules';
import {
  TRIP_PAUSE_MAX_MINUTES,
  TRIP_PAUSE_MIN_MINUTES,
  TRIP_PAUSE_REASONS,
  TRIP_RETURN_REASONS,
  DRIVER_ROUTE_MODES,
} from '../trip-rules';
import { PLACE_STAGES } from '../../../common/settings/place-areas';
import type { PlaceStage } from '../../../common/settings/place-areas';
import { DRIVER_RETURN_REASONS } from '../../../common/settings/dispatch-rules';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Length,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  CLIENT_PIN_SOURCES,
  PIN_SOURCES,
} from '../../../common/utils/pin-source.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  TIME_WINDOW_KINDS,
  type TimeWindowKind,
} from '../../../common/utils/time-window.util';
import {
  OrderLifecycleStatus,
  OrderType,
  OrderDiscountType,
  OrderLogisticsMode,
  OrderFulfillmentMode,
  RewashCategory,
  REWASH_CATEGORIES,
  CancelReasonCategory,
} from '../../../common/enums';
import {
  SERVICE_ITEM_KINDS,
  type ServiceItemKind,
} from '../../../common/settings/service-catalog';
import {
  EXPECTED_COUNT_MAX,
  EXPECTED_ITEMS_MAX,
} from '../../../common/utils/expected-items.util';
import { IsUploadPath } from '../../../common/decorators/is-upload-path.decorator';

/** Kelishilgan qo'shimcha xizmat — nomi va narxini server oladi. */
export class OrderServiceAddonDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiProperty()
  @IsUUID()
  addonId: string;
}

/** Mijoz aytgan taxminiy buyum — `expected-items.util.ts`. */
export class ExpectedItemDto {
  @ApiProperty({ example: 'Gilam' })
  @IsString()
  @Length(1, 80)
  name: string;

  @ApiPropertyOptional({ enum: SERVICE_ITEM_KINDS })
  @IsOptional()
  @IsIn(SERVICE_ITEM_KINDS)
  kind?: ServiceItemKind;

  @ApiProperty({ example: 3 })
  @IsInt()
  @Min(1)
  @Max(EXPECTED_COUNT_MAX)
  count: number;
}

export class ServicePriceOverrideDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice: number;

  /**
   * Shu o'lchovdan (m² / kg / dona — xizmat birligida) boshlab amal qiladi:
   * buyurtmadagi shu xizmatning JAMI o'lchovi bo'yicha. Bo'sh — har doim.
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minQuantity?: number | null;
}

export class CreateOrderItemDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  length?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  area?: number;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;
}

export class CreateOrderDto {
  @ApiProperty()
  @IsUUID()
  customerId: string;

  @ApiPropertyOptional({
    enum: OrderFulfillmentMode,
    default: OrderFulfillmentMode.WORKSHOP,
  })
  @IsOptional()
  @IsEnum(OrderFulfillmentMode)
  fulfillmentMode?: OrderFulfillmentMode;

  @ApiPropertyOptional({
    description: 'Joyida yuvuvchi (faqat fulfillmentMode=on_site)',
  })
  @IsOptional()
  @IsUUID()
  onSiteWasherId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  driverId?: string;

  @ApiPropertyOptional({
    description:
      'Yetkazish haydovchisi (ixtiyoriy). Olib kelish haydovchisi bilan bir xil bo‘lishi mumkin.',
  })
  @IsOptional()
  @IsUUID()
  deliveryDriverId?: string;

  @ApiPropertyOptional({
    enum: OrderLogisticsMode,
    default: OrderLogisticsMode.DRIVER,
  })
  @IsOptional()
  @IsEnum(OrderLogisticsMode)
  pickupMode?: OrderLogisticsMode;

  @ApiPropertyOptional({
    enum: OrderLogisticsMode,
    default: OrderLogisticsMode.DRIVER,
  })
  @IsOptional()
  @IsEnum(OrderLogisticsMode)
  deliveryMode?: OrderLogisticsMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Olib kelish haydovchisi uchun izoh' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  driverNote?: string;

  @ApiPropertyOptional({
    description: 'Joyida yuvuvchi uchun izoh (faqat on_site)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  onSiteNote?: string;

  @ApiPropertyOptional({
    description: 'Ixtiyoriy: olib kelish rejalashtirilgan vaqt (ISO)',
  })
  @IsOptional()
  @IsDateString()
  pickupScheduledAt?: string;

  @ApiPropertyOptional({
    nullable: false,
    description: 'Kelishilgan oraliq OXIRI (ISO) — `time-window.util.ts`',
  })
  @IsOptional()
  @IsDateString()
  pickupWindowEnd?: string;

  @ApiPropertyOptional({
    enum: TIME_WINDOW_KINDS,
    nullable: false,
    description: 'exact | range | until | day; bo‘sh = aniq vaqt',
  })
  @IsOptional()
  @IsIn(TIME_WINDOW_KINDS)
  pickupWindowKind?: TimeWindowKind;

  @ApiPropertyOptional({
    description: 'Ixtiyoriy: joyida tashrif vaqti (ISO)',
  })
  @IsOptional()
  @IsDateString()
  onSiteScheduledAt?: string;

  @ApiPropertyOptional({
    enum: OrderType,
    default: OrderType.STANDARD,
    description: "Buyurtma turi — va'da muddatini belgilaydi",
  })
  @IsOptional()
  @IsEnum(OrderType)
  orderType?: OrderType;

  @ApiPropertyOptional({
    description:
      'Darhol shoshilinch qilib yaratish (ruxsat: order_mark_urgent)',
  })
  @IsOptional()
  @IsBoolean()
  isUrgent?: boolean;

  @ApiPropertyOptional({
    description: 'Shoshilinchga olish sababi (isUrgent bo‘lsa majburiy)',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  urgentReason?: string;

  @ApiPropertyOptional({
    description:
      'Mijozga va’da qilingan muddat (ISO). Berilmasa turdan avtomatik hisoblanadi.',
  })
  @IsOptional()
  @IsDateString()
  promisedAt?: string;

  @ApiPropertyOptional({
    description:
      'Shu buyurtma manzili (mijoz kartasidan farq qilsa). Bo‘sh = kartadagi.',
  })
  @IsOptional()
  @IsString()
  serviceAddress?: string;

  @ApiPropertyOptional({ description: 'Buyurtma manzili orientiri' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  serviceAddressDetails?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  serviceLocationLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  serviceLocationLng?: number;

  @ApiPropertyOptional({ description: 'Buyurtma nuqtasining manbasi' })
  @IsOptional()
  @IsIn(PIN_SOURCES)
  serviceLocationSource?: string;

  @ApiPropertyOptional({ type: [CreateOrderItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items?: CreateOrderItemDto[];

  @ApiPropertyOptional({
    enum: OrderDiscountType,
    default: OrderDiscountType.NONE,
  })
  @IsOptional()
  @IsEnum(OrderDiscountType)
  discountType?: OrderDiscountType;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  discountValue?: number;

  /**
   * Aksiya promokodi. Rad etilsa buyurtma OCHILMAYDI (xato sababi bilan) —
   * operator kodni tuzatadi yoki olib tashlaydi.
   */
  @ApiPropertyOptional({ example: 'BAHOR20' })
  @IsOptional()
  @IsString()
  @Length(1, 40)
  promoCode?: string;

  @ApiPropertyOptional({ type: [ServicePriceOverrideDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServicePriceOverrideDto)
  servicePriceOverrides?: ServicePriceOverrideDto[];

  /** Qo'shimcha xizmatlar (faqat sexda); berilmasa — o'zgarmaydi. */
  @ApiPropertyOptional({ type: [OrderServiceAddonDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => OrderServiceAddonDto)
  serviceAddons?: OrderServiceAddonDto[];

  @ApiPropertyOptional({
    type: [ExpectedItemDto],
    description: 'Mijoz aytgan taxminiy buyumlar — summaga kirmaydi',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(EXPECTED_ITEMS_MAX)
  @ValidateNested({ each: true })
  @Type(() => ExpectedItemDto)
  expectedItems?: ExpectedItemDto[];

  /**
   * Operator mijozdan so'radi: aksiya SMS'iga rozi. Formada standartda
   * belgilangan (rahbar qarori, 2026-11-29); mijoz «yo'q» desa olib
   * tashlanadi. Faqat ROZILIK beradi — mavjud rozilikni olib tashlamaydi.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  promoSmsConsent?: boolean;
}

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: OrderLifecycleStatus })
  @IsEnum(OrderLifecycleStatus)
  status: OrderLifecycleStatus;
}

export class UpdateItemStatusDto {
  @ApiProperty({ enum: OrderLifecycleStatus })
  @IsEnum(OrderLifecycleStatus)
  status: OrderLifecycleStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  rackNumber?: string;

  @ApiPropertyOptional({
    description:
      "Joy qaysi javonda (hudud id'si, `default` — «Umumiy»); yo'q — bo'limning birinchi joyi",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  rackAreaId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  dryingLocation?: string;

  @ApiPropertyOptional({
    description:
      "Joy qaysi quritish joyida (hudud id'si, `default` — «Umumiy»); yo'q — bo'limning birinchi joyi",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  dryingAreaId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUploadPath()
  evidenceUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  evidenceNote?: string;

  @ApiPropertyOptional({
    description: 'Qayta yuvish sababi (sifatga shikoyat)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  rewashReason?: string;

  @ApiPropertyOptional({ enum: RewashCategory })
  @IsOptional()
  @IsIn(REWASH_CATEGORIES)
  rewashCategory?: RewashCategory;

  @ApiPropertyOptional({ type: [String], enum: RewashCategory })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsIn(REWASH_CATEGORIES, { each: true })
  rewashExtraCategories?: RewashCategory[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Qayta yuvish sababi rasmlari',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUploadPath({ each: true })
  rewashPhotos?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  length?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  area?: number;
}

export class LookupShortIdDto {
  @ApiProperty({ example: '1055-1' })
  @IsString()
  @IsNotEmpty()
  shortId: string;
}

export class LabelScanDto {
  @ApiProperty({ example: 'K7M4QX' })
  @IsString()
  @IsNotEmpty()
  code: string;

  /** Skanermi yoki qo'lda yozilganmi — izda alohida ko'rinadi. */
  @ApiProperty({ enum: ['scan', 'manual'] })
  @IsIn(['scan', 'manual'])
  method: 'scan' | 'manual';
}

export class LabelProofDto extends LabelScanDto {
  @ApiProperty({ enum: LABEL_PROOF_STEPS })
  @IsIn(LABEL_PROOF_STEPS)
  step: LabelProofStep;

  /** Bitta buyum amalida: yorliq aynan shu buyumniki bo'lsin. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  itemId?: string;
}

export class LabelProofCheckDto {
  @ApiProperty({ example: 'K7M4QX' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ enum: LABEL_PROOF_STEPS })
  @IsIn(LABEL_PROOF_STEPS)
  step: LabelProofStep;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  itemId?: string;
}

export class LabelProofUndoDto {
  @ApiProperty()
  @IsUUID()
  itemId: string;

  @ApiProperty({ enum: LABEL_PROOF_STEPS })
  @IsIn(LABEL_PROOF_STEPS)
  step: LabelProofStep;
}

export class SkipLabelsDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class ReissueLabelDto {
  /** Majburiyligi holatga bog'liq — qaror servisda. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class SplitOrderDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  readyItemIds: string[];
}

export class AssignDriverDto {
  @ApiPropertyOptional({
    description: "Bo'sh qoldirilsa — barcha haydovchilar havzasi",
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  driverId?: string | null;
}

export class AssignOnSiteWasherDto {
  @ApiPropertyOptional({
    description: "Bo'sh qoldirilsa — ochiq navbat (claim)",
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  onSiteWasherId?: string | null;
}

export class AssignDeliveryDriverDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  deliveryDriverId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  deliveryScheduledAt?: string;

  @ApiPropertyOptional({
    nullable: false,
    description: 'Kelishilgan oraliq OXIRI (ISO) — `time-window.util.ts`',
  })
  @IsOptional()
  @IsDateString()
  deliveryWindowEnd?: string;

  @ApiPropertyOptional({
    enum: TIME_WINDOW_KINDS,
    nullable: false,
    description: 'exact | range | until | day; bo‘sh = aniq vaqt',
  })
  @IsOptional()
  @IsIn(TIME_WINDOW_KINDS)
  deliveryWindowKind?: TimeWindowKind;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryNotes?: string;
}

export class RequestStorageDto {
  @ApiPropertyOptional({ description: "Skladga qo'yish sababi" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  storageReason?: string;

  @ApiPropertyOptional({
    description: 'Mijoz aytgan taxminiy olib berish sanasi',
  })
  @IsOptional()
  @IsDateString()
  expectedRetrievalAt?: string;
}

export class ReturnToStorageDto {
  @ApiPropertyOptional({
    enum: ['storage', 'rewash', 'reschedule'],
    description:
      "Haydovchi tanlagan taqdir (bilmasa — bo'sh, admin hal qiladi)",
  })
  @IsOptional()
  @IsIn(['storage', 'rewash', 'reschedule'])
  disposition?: 'storage' | 'rewash' | 'reschedule';

  @ApiPropertyOptional({
    description: 'Qaytarish izohi (mijoz qabul qilmadi va h.k.)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({
    description: 'Mijoz aytgan taxminiy keyingi yetkazish sanasi',
  })
  @IsOptional()
  @IsDateString()
  expectedRetrievalAt?: string;
}

export class ReturnItemsForRewashDto {
  @ApiProperty({
    type: [String],
    description: 'Qayta yuvishga qaytariladigan buyum ID lari',
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  itemIds: string[];

  @ApiProperty({ enum: REWASH_CATEGORIES, description: 'Asosiy kategoriya' })
  @IsIn(REWASH_CATEGORIES)
  category: RewashCategory;

  @ApiPropertyOptional({
    type: [String],
    enum: REWASH_CATEGORIES,
    description: 'Qo‘shimcha kategoriyalar (max 2)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsIn(REWASH_CATEGORIES, { each: true })
  extraCategories?: RewashCategory[];

  @ApiPropertyOptional({ description: 'Qo‘shimcha izoh ("Boshqa"da majburiy)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ type: [String], description: 'Nuqson rasmlari (URL)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUploadPath({ each: true })
  photos?: string[];
}

/** Joyida yakunlangan buyurtmani qayta yuvishga ochish (to‘lov yo‘q). */
export class RequestOnSiteRewashDto {
  @ApiProperty({
    enum: ['all', 'items'],
    description:
      'all — qayta tashrif (buyumni yuvuvchi joyida belgilaydi); items — operator oldindan tanlaydi',
  })
  @IsIn(['all', 'items'])
  scope: 'all' | 'items';

  @ApiPropertyOptional({
    type: [String],
    description: 'scope=items bo‘lsa majburiy',
  })
  @ValidateIf((o: RequestOnSiteRewashDto) => o.scope === 'items')
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  itemIds?: string[];

  @ApiProperty({ description: 'Qayta yuvishga boradigan joyida yuvuvchi' })
  @IsUUID()
  onSiteWasherId: string;

  @ApiProperty({ enum: REWASH_CATEGORIES, description: 'Asosiy kategoriya' })
  @IsIn(REWASH_CATEGORIES)
  category: RewashCategory;

  @ApiPropertyOptional({
    type: [String],
    enum: REWASH_CATEGORIES,
    description: 'Qo‘shimcha kategoriyalar (max 2)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsIn(REWASH_CATEGORIES, { each: true })
  extraCategories?: RewashCategory[];

  @ApiPropertyOptional({ description: 'Qo‘shimcha izoh ("Boshqa"da majburiy)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ type: [String], description: 'Nuqson rasmlari (URL)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUploadPath({ each: true })
  photos?: string[];
}

export class StartOnSiteRewashWorkDto {
  @ApiPropertyOptional({
    type: [String],
    description:
      'Qayta yuvish buyumlari — operator oldindan tanlamagan bo‘lsa majburiy',
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  itemIds?: string[];
}

export class CancelOrderDto {
  @ApiProperty({
    enum: CancelReasonCategory,
    description: 'Bekor qilish turi (majburiy)',
  })
  @IsEnum(CancelReasonCategory)
  category: CancelReasonCategory;

  @ApiProperty({
    description: 'Bekor qilish izohi (majburiy)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class CancelOrderItemDto {
  @ApiProperty({ description: 'Bekor qilish izohi (majburiy)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class ReportItemNotArrivedDto {
  @ApiPropertyOptional({
    description:
      'Ixtiyoriy izoh (masalan «haydovchi 2 ta dedi, 1 ta keldi»). Sabab ' +
      'oqimdan ANIQ, shuning uchun majburiy emas — qabul payti ortiqcha ' +
      'to‘siq qo‘ymaymiz.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/**
 * Qabulda ORTIQCHA chiqqan buyum.
 *
 * `RecordPickupItemsDto` dan ATAYLAB tor: qabul qiluvchi faqat XIZMAT va
 * SONNI ayta oladi. O'lcham keyin yuvuvchida olinadi, narx esa tijorat
 * qarori — uni katalogdan olamiz, aks holda sexdagi xodim kelishilgan
 * narxni bilmay o'zgartirib yuborardi.
 */
export class AddItemsAtIntakeLineDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiProperty({ minimum: 1, maximum: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;

  // O'lcham — ixtiyoriy, olib kelish qatorlaridagidek: qabul qiluvchi
  // o'lchagan bo'lsa yozib qo'yadi, yo'qsa yuvuvchi o'lchaydi.
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  length?: number;

  @ApiPropertyOptional({
    description:
      'Bitta buyum vazni (kg) — faqat kg xizmatda; bo‘sh bo‘lsa tsexda tortiladi',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(1000)
  weight?: number;

  // Haydovchidagi buyum oynasi bilan bir xil (egasi, 2026-12-12): ortiqcha
  // kelgan gilamga ham ish belgilanadi. Narx baribir katalogdan — `unitPrice` yo'q.
  @ApiPropertyOptional({
    type: () => [PickupLineAddonDto],
    description: 'Qo‘shimcha ishlar buyum bo‘yicha; berilmasa — buyurtma kelishuviga ergashadi',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PickupLineAddonDto)
  addons?: PickupLineAddonDto[];
}

export class AddItemsAtIntakeDto {
  @ApiProperty({ type: [AddItemsAtIntakeLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AddItemsAtIntakeLineDto)
  lines: AddItemsAtIntakeLineDto[];

  @ApiPropertyOptional({
    description:
      'Ixtiyoriy izoh (masalan «haydovchi 2 ta dedi, 3 ta keldi»). Sabab ' +
      'oqimdan ANIQ, shuning uchun majburiy emas.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class MarkItemLostDto {
  @ApiProperty({
    description:
      'Yo‘qolish izohi (majburiy): qayerda va qanday holatda yo‘qolgani',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class ConfirmIntakeDto {
  @ApiPropertyOptional({
    enum: ['storage', 'rewash', 'reschedule'],
    description: 'Faqat "qabul qilmadi" uchun: buyum taqdiri',
  })
  @IsOptional()
  @IsIn(['storage', 'rewash', 'reschedule'])
  disposition?: 'storage' | 'rewash' | 'reschedule';

  @ApiPropertyOptional({
    enum: REWASH_CATEGORIES,
    description: 'disposition=rewash bo‘lsa asosiy kategoriya',
  })
  @ValidateIf((o: ConfirmIntakeDto) => o.disposition === 'rewash')
  @IsIn(REWASH_CATEGORIES)
  category?: RewashCategory;

  @ApiPropertyOptional({ type: [String], enum: RewashCategory })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsIn(REWASH_CATEGORIES, { each: true })
  extraCategories?: RewashCategory[];

  @ApiPropertyOptional({ description: 'Izoh (masalan qayta yuvish sababi)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  /**
   * Buyurtma sexning qaysi joyiga qo'yildi.
   * Majburiyligi korxona sozlamasidan (`field_rules.intake_location`).
   */
  @ApiPropertyOptional({
    description: 'Tsexdagi joy (masalan "2-blok, 5-qator")',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  intakeLocation?: string;

  /**
   * Buyumlar turli QABUL HUDUDIGA tegishli bo'lsa — har hududning joyi:
   * kalit hudud id'si (`default` — «Umumiy»). Yo'q kalitga `intakeLocation`
   * olinadi; umuman yuborilmasa — hudud bitta deb hisoblanadi.
   */
  @ApiPropertyOptional({
    description: "Hudud bo'yicha tsexdagi joy: { [areaId | 'default']: joy }",
    example: { default: '12' },
  })
  @IsOptional()
  @IsObject()
  areaLocations?: Record<string, string>;

  /**
   * Har buyumning o'z joyi (egasi, 2026-12-12): bir hududda parda A ga,
   * adyol B ga. Kalit — buyum id'si; yo'q kalitga `areaLocations` / `intakeLocation`.
   */
  @ApiPropertyOptional({
    description: "Buyum bo'yicha tsexdagi joy: { [itemId]: joy }",
  })
  @IsOptional()
  @IsObject()
  itemLocations?: Record<string, string>;

  @ApiPropertyOptional({
    description: "Omborga qo'yishda taxminiy olib berish sanasi",
  })
  @IsOptional()
  @IsDateString()
  expectedRetrievalAt?: string;

  /**
   * QAYTA YETKAZISH uchun: qaytib kelgan buyum sexning qaysi JAVONIGA
   * qo'yildi. Buyum mashinaga chiqib qaytgan — eski qadoqlash javoni
   * endi to'g'ri emas, shuning uchun qayta yoziladi.
   * Majburiyligi korxona sozlamasidan (`field_rules.packaging_rack`).
   */
  @ApiPropertyOptional({
    description: 'Qayta yetkazishda: buyum qaysi javonga qo‘yildi',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  rackNumber?: string;

  @ApiPropertyOptional({
    description:
      "Joy qaysi javonda (hudud id'si, `default` — «Umumiy»); yo'q — bo'limning birinchi joyi",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  rackAreaId?: string;

  /**
   * OMBORGA QO'YISHDA: ombordagi joy. Kiritilsa buyum darrov omborga
   * joylashtiriladi (`IN_STORAGE`), aks holda avvalgidek «omborga qo'yish
   * kutilmoqda» bo'lib qoladi va joyni ombor xodimi keyinroq kiritadi.
   * Majburiyligi korxona sozlamasidan (`field_rules.warehouse_location`).
   */
  @ApiPropertyOptional({
    description: "Omborga qo'yishda: ombordagi joy (masalan «A-3»)",
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  warehouseLocation?: string;
}

export class UpdateIntakeLocationDto {
  /**
   * Yangi joy. Rejim «majburiy» bo'lsa bo'sh bo'lishi mumkin emas,
   * «ixtiyoriy» bo'lsa bo'sh yuborish joyni tozalaydi.
   */
  @ApiPropertyOptional({
    description: 'Tsexdagi joy (masalan "2-blok, 5-qator")',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  intakeLocation?: string;
}

/** Haydovchi eshikda — shu buyurtma manzili/nuqtasi (mijoz kartasiga tegmaydi). */
export class UpdateOrderServiceLocationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressDetails?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  locationLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  locationLng?: number;

  @ApiPropertyOptional({ enum: CLIENT_PIN_SOURCES })
  @IsOptional()
  @IsIn(CLIENT_PIN_SOURCES)
  locationSource?: string;
}

export class ConfirmStorageDto {
  /** Majburiyligi korxona sozlamasidan (`field_rules.warehouse_location`). */
  @ApiPropertyOptional({ description: 'Skladdagi joy/seksiya (masalan "A-3")' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  warehouseLocation?: string;

  @ApiPropertyOptional({
    description: 'Mijoz aytgan taxminiy olib berish sanasi',
  })
  @IsOptional()
  @IsDateString()
  expectedRetrievalAt?: string;
}

export class UpdateStorageDto {
  @ApiPropertyOptional({ description: 'Skladdagi joy/seksiya' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  warehouseLocation?: string;

  @ApiPropertyOptional({ description: "Skladga qo'yish sababi" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  storageReason?: string;

  @ApiPropertyOptional({
    description: 'Yangilangan taxminiy olib berish sanasi',
  })
  @IsOptional()
  @IsDateString()
  expectedRetrievalAt?: string;
}

/** Qatordagi qo'shimcha ish: nechta buyumga (birinchi `count` tasiga). */
export class PickupLineAddonDto {
  @ApiProperty()
  @IsUUID()
  addonId: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  count: number;
}

export class RecordPickupLineDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  length?: number;

  @ApiPropertyOptional({
    description:
      'Bitta buyum vazni (kg) — faqat kg xizmatda; bo‘sh bo‘lsa tsexda tortiladi',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(1000)
  weight?: number;

  @ApiPropertyOptional({
    description: 'Kelishilgan birlik narxi (bo‘sh bo‘lsa katalog narxi)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional({
    description:
      'Tahrirda: shu qator qaysi buyum. Berilsa buyum (va QR yorlig‘i) saqlanadi — `planPickupItems`',
  })
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @ApiPropertyOptional({
    type: [PickupLineAddonDto],
    description:
      'Qo‘shimcha ishlar buyum bo‘yicha. Berilsa (bo‘sh ham) — buyumlar o‘z ishlari bilan; berilmasa — buyurtma kelishuviga ergashadi',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PickupLineAddonDto)
  addons?: PickupLineAddonDto[];
}

export class RecordPickupItemsDto {
  @ApiProperty({ type: [RecordPickupLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecordPickupLineDto)
  lines: RecordPickupLineDto[];
}

/**
 * Sexda mijoz o‘zi olib kelgan buyurtma buyumlarini yozish / sexga topshirish.
 * `lines` + pending → qoralama (PENDING); `lines` + pending_intake → tahrir.
 * `lines` bo‘sh → mavjud PENDING buyumlar PENDING_INTAKE ga (sexga topshirish).
 */
export class ReceiveCustomerIntakeDto {
  @ApiPropertyOptional({ type: [RecordPickupLineDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecordPickupLineDto)
  lines?: RecordPickupLineDto[];
}

/** Olib kelishda buyumga nuqson: ko'p rasm + izoh (bo'sh massiv/izoh = tozalash). */
export class PickupItemEvidenceDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUploadPath({ each: true })
  @MaxLength(500, { each: true })
  photos?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class WorkerSharePercentDto {
  @ApiProperty()
  @IsUUID()
  workerId!: string;

  @ApiProperty({
    description: 'Foiz (0–100). Barcha ulushlar yig‘indisi 100 bo‘lishi kerak.',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  percent!: number;
}

/**
 * Joyida ishni boshlash qatori: xizmat + ixtiyoriy shu qator (buyumlar) uchun jamoa.
 * Berilmasa — StartOnSiteWorkDto dagi umumiy additionalWasherIds/shares ishlatiladi.
 */
export class OnSiteStartLineDto extends RecordPickupLineDto {
  @ApiPropertyOptional({
    description:
      'Shu qator buyumlari uchun asosiy yuvuvchi (bo‘sh = buyurtma lead)',
  })
  @IsOptional()
  @IsUUID()
  leadWasherId?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Shu qator buyumlari uchun yordamchi yuvuvchilar',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  additionalWasherIds?: string[];

  @ApiPropertyOptional({ type: [WorkerSharePercentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkerSharePercentDto)
  shares?: WorkerSharePercentDto[];
}

/** Joyida ishni boshlash: saqlangan buyumlar + ixtiyoriy yordamchilar. */
export class StartOnSiteWorkDto {
  /** Eski mijoz: qatorlar bilan birga boshlash. Yangi oqim: bo‘sh body — faqat yetib kelindi. */
  @ApiPropertyOptional({ type: [OnSiteStartLineDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OnSiteStartLineDto)
  lines?: OnSiteStartLineDto[];

  /** Barcha qatorlarga fallback (qatorda jamoa berilmaganda). */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  additionalWasherIds?: string[];

  @ApiPropertyOptional({ type: [WorkerSharePercentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkerSharePercentDto)
  shares?: WorkerSharePercentDto[];
}

export class MeasureAndWashDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  length?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  area?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  additionalWasherIds?: string[];

  /** Faqat admin: yuvishni boshqa yuvuvchi nomidan boshlash. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  leadWasherId?: string;

  /** Berilsa — teng bo‘lish o‘rniga qo‘lda foizlar (lead + yordamchilar). */
  @ApiPropertyOptional({ type: [WorkerSharePercentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkerSharePercentDto)
  shares?: WorkerSharePercentDto[];
}

export class SetWashersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsUUID('all', { each: true })
  washerIds: string[];

  /**
   * Shu buyum asosiy yuvuvchisi. Berilsa — lead almashtiriladi;
   * eski lead washerIds da bo‘lmasa buyumdan olib tashlanadi.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  leadWasherId?: string;

  /** Berilsa — teng bo‘lish o‘rniga qo‘lda foizlar qo‘llanadi. */
  @ApiPropertyOptional({ type: [WorkerSharePercentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkerSharePercentDto)
  shares?: WorkerSharePercentDto[];
}

export class SetPackagersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsUUID('all', { each: true })
  packagerIds: string[];

  @ApiPropertyOptional({ type: [WorkerSharePercentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkerSharePercentDto)
  shares?: WorkerSharePercentDto[];
}

export class PackageItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  rackNumber?: string;

  @ApiPropertyOptional({
    description:
      "Joy qaysi javonda (hudud id'si, `default` — «Umumiy»); yo'q — bo'limning birinchi joyi",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  rackAreaId?: string;
}

/** Buyum turidagi quritish vaqti chegarasi bilan bir xil (`service.dto.ts`) — 72 soat. */
const ITEM_DRYING_MINUTES_MAX = 72 * 60;

export class CompleteWashDto {
  @ApiPropertyOptional({
    description:
      'Buyum yuvishdan quruq chiqdi — quritish o‘tkazib yuboriladi, joy so‘ralmaydi. Berilmasa — ho‘l',
  })
  @IsOptional()
  @IsBoolean()
  dry?: boolean;

  @ApiPropertyOptional({
    description: 'Quritish joyi — majburiyligi korxona sozlamasidan',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  dryingLocation?: string;

  @ApiPropertyOptional({
    description:
      "Joy qaysi quritish joyida (hudud id'si, `default` — «Umumiy»); yo'q — bo'limning birinchi joyi",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  dryingAreaId?: string;

  @ApiPropertyOptional({
    description:
      'Shu buyum necha daqiqa quriydi; yo‘q — buyum turining odatdagi vaqti',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(ITEM_DRYING_MINUTES_MAX)
  dryingMinutes?: number;
}

export class SetDryingTimeDto {
  @ApiProperty({ description: 'Hozirdan boshlab yana necha daqiqa quriydi' })
  @IsInt()
  @Min(1)
  @Max(ITEM_DRYING_MINUTES_MAX)
  minutes: number;
}

export class SetDryingPlaceDto {
  @ApiPropertyOptional({
    description: 'Quritish joyi — bo‘sh qoldirish faqat joy ixtiyoriy bo‘lsa',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  dryingLocation?: string;

  @ApiPropertyOptional({
    description: "Qaysi quritish joyida (hudud id'si, `default` — «Umumiy»)",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  dryingAreaId?: string;
}

export class SetItemPlaceDto {
  @ApiProperty({
    enum: PLACE_STAGES,
    description:
      'Odam qaysi joyni yozyapti. Buyum shu orada keyingi bosqichga o‘tgan bo‘lsa — rad',
  })
  @IsIn([...PLACE_STAGES])
  stage: PlaceStage;

  @ApiProperty({ description: 'Joy kodi (A, A1 …) yoki nomi' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  location: string;

  @ApiPropertyOptional({
    description: "Qaysi joyda (hudud id'si, `default` — «Umumiy»)",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;
}

export class StartPackagingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  rackNumber?: string;

  @ApiPropertyOptional({
    description:
      "Joy qaysi javonda (hudud id'si, `default` — «Umumiy»); yo'q — bo'limning birinchi joyi",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  rackAreaId?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  additionalPackagerIds?: string[];

  /** Faqat admin: qadoqlashni boshqa qadoqlovchi nomidan boshlash. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  leadPackagerId?: string;

  /** Berilsa — teng bo‘lish o‘rniga qo‘lda foizlar (lead + yordamchilar). */
  @ApiPropertyOptional({ type: [WorkerSharePercentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkerSharePercentDto)
  shares?: WorkerSharePercentDto[];
}

export class RewashItemDto {
  @ApiProperty({ enum: REWASH_CATEGORIES, description: 'Asosiy kategoriya' })
  @IsIn(REWASH_CATEGORIES)
  category: RewashCategory;

  @ApiPropertyOptional({
    type: [String],
    enum: REWASH_CATEGORIES,
    description: 'Qo‘shimcha kategoriyalar (max 2)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsIn(REWASH_CATEGORIES, { each: true })
  extraCategories?: RewashCategory[];

  @ApiPropertyOptional({
    description: 'Qo‘shimcha izoh ("Boshqa"da majburiy)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Qayta yuvish sababi rasmlari',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUploadPath({ each: true })
  photos?: string[];
}

export class CorrectOrderItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  length?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  area?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  rackNumber?: string;

  @ApiPropertyOptional({
    description:
      "Joy qaysi javonda (hudud id'si, `default` — «Umumiy»); yo'q — bo'limning birinchi joyi",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  rackAreaId?: string;

  @ApiPropertyOptional({ description: 'Tuzatish sababi' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ description: 'Nuqson izohi (bo‘sh = tozalash)' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  defectNote?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Nuqson rasmlari (bo‘sh massiv = tozalash)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUploadPath({ each: true })
  @MaxLength(500, { each: true })
  defectPhotos?: string[];
}

export class UpdateOrderAdminDto {
  @ApiPropertyOptional({
    type: [ExpectedItemDto],
    description: 'Taxminiy buyumlar; bo‘sh ro‘yxat — tozalash',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(EXPECTED_ITEMS_MAX)
  @ValidateNested({ each: true })
  @Type(() => ExpectedItemDto)
  expectedItems?: ExpectedItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Olib kelish vaqti (ISO) yoki tozalash uchun null',
  })
  @IsOptional()
  @ValidateIf((o: UpdateOrderAdminDto) => o.pickupScheduledAt !== null)
  @IsDateString()
  pickupScheduledAt?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Kelishilgan oraliq OXIRI (ISO) — `time-window.util.ts`',
  })
  @IsOptional()
  @ValidateIf((o: UpdateOrderAdminDto) => o.pickupWindowEnd !== null)
  @IsDateString()
  pickupWindowEnd?: string | null;

  @ApiPropertyOptional({
    enum: TIME_WINDOW_KINDS,
    nullable: true,
    description: 'exact | range | until | day; bo‘sh = aniq vaqt',
  })
  @IsOptional()
  @ValidateIf((o: UpdateOrderAdminDto) => o.pickupWindowKind !== null)
  @IsIn(TIME_WINDOW_KINDS)
  pickupWindowKind?: TimeWindowKind | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  deliveryNotes?: string;

  @ApiPropertyOptional({ description: 'Olib kelish haydovchisi uchun izoh' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  driverNote?: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Joyida tashrif vaqti (ISO) yoki tozalash uchun null',
  })
  @IsOptional()
  @ValidateIf((o: UpdateOrderAdminDto) => o.onSiteScheduledAt !== null)
  @IsDateString()
  onSiteScheduledAt?: string | null;

  @ApiPropertyOptional({ description: 'Joyida yuvuvchi uchun izoh' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  onSiteNote?: string;

  @ApiPropertyOptional({
    enum: OrderType,
    description: "Buyurtma turi. O'zgarsa va'da qayta hisoblanadi.",
  })
  @IsOptional()
  @IsEnum(OrderType)
  orderType?: OrderType;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Va’da muddati (ISO). Qiymat berilsa — qo‘lda kiritilgan deb belgilanadi ' +
      'va avtomatik qayta hisoblash uni bosmaydi. null — avtomatikka qaytariladi.',
  })
  @IsOptional()
  @ValidateIf((o: UpdateOrderAdminDto) => o.promisedAt !== null)
  @IsDateString()
  promisedAt?: string | null;

  @ApiPropertyOptional({ enum: OrderDiscountType })
  @IsOptional()
  @IsEnum(OrderDiscountType)
  discountType?: OrderDiscountType;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  discountValue?: number;

  @ApiPropertyOptional({ type: [ServicePriceOverrideDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServicePriceOverrideDto)
  servicePriceOverrides?: ServicePriceOverrideDto[];

  /** Qo'shimcha xizmatlar (faqat sexda); berilmasa — o'zgarmaydi. */
  @ApiPropertyOptional({ type: [OrderServiceAddonDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => OrderServiceAddonDto)
  serviceAddons?: OrderServiceAddonDto[];
}

/** Olib kelish / yetkazish usulini keyinroq o‘zgartirish. */
export class UpdateLogisticsModeDto {
  @ApiPropertyOptional({ enum: OrderLogisticsMode })
  @IsOptional()
  @IsEnum(OrderLogisticsMode)
  pickupMode?: OrderLogisticsMode;

  @ApiPropertyOptional({ enum: OrderLogisticsMode })
  @IsOptional()
  @IsEnum(OrderLogisticsMode)
  deliveryMode?: OrderLogisticsMode;
}

/** Buyurtmani shoshilinchga olish / shoshilinchdan chiqarish. */
export class SetOrderUrgentDto {
  @ApiProperty({ description: 'true — shoshilinchga olish, false — chiqarish' })
  @IsBoolean()
  isUrgent: boolean;

  @ApiPropertyOptional({
    description:
      "Sabab — shoshilinchga olishda MAJBURIY (nizoda dalil bo'ladi).",
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/** Haydovchi: mijoz uyida olib kelish paytida tur (standart ↔ tezkor). */
export class UpdatePickupOrderTypeDto {
  @ApiProperty({
    enum: OrderType,
    description:
      'Yangi buyurtma turi. O‘zgarsa va’da (agar qo‘lda emas) qayta hisoblanadi.',
  })
  @IsEnum(OrderType)
  orderType: OrderType;
}

/** To'xtashni uzaytirish — qo'shiladigan daqiqa. */
export class TripPauseExtendDto {
  @ApiProperty({
    minimum: TRIP_PAUSE_MIN_MINUTES,
    maximum: TRIP_PAUSE_MAX_MINUTES,
  })
  @IsInt()
  @Min(TRIP_PAUSE_MIN_MINUTES)
  @Max(TRIP_PAUSE_MAX_MINUTES)
  minutes: number;
}

/** «Bugungi reys» tartibi: avval yetkazish / aralash / avval olib kelish. */
export class DriverRouteModeDto {
  @ApiProperty({ enum: DRIVER_ROUTE_MODES })
  @IsIn(DRIVER_ROUTE_MODES as unknown as string[])
  mode: string;
}

/** «Bugungi reys» navbati — `pickup:<id>` / `delivery:<id>` kalitlari. */
export class DriverVanFullDto {
  @ApiProperty()
  @IsBoolean()
  full: boolean;

  /** Sexdan olmasdan chiqish — mashinada yuk bo'lmasa ham. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  skip?: boolean;
}

export class DriverRouteOrderDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(300)
  @IsString({ each: true })
  order: string[];
}

/** Sexga qaytish sababi. Ixtiyoriy — eski mobil ilova yubormaydi. */
export class TripReturnDto {
  @ApiPropertyOptional({ enum: TRIP_RETURN_REASONS })
  @IsOptional()
  @IsIn(TRIP_RETURN_REASONS as unknown as string[])
  reason?: string;
}

/** Safar ichida to'xtash — sabab va taxminiy davomiylik (`DriverTripService`). */
export class TripPauseDto {
  @ApiProperty({ enum: TRIP_PAUSE_REASONS })
  @IsIn(TRIP_PAUSE_REASONS as unknown as string[])
  reason: string;

  @ApiProperty({
    minimum: TRIP_PAUSE_MIN_MINUTES,
    maximum: TRIP_PAUSE_MAX_MINUTES,
  })
  @IsInt()
  @Min(TRIP_PAUSE_MIN_MINUTES)
  @Max(TRIP_PAUSE_MAX_MINUTES)
  minutes: number;
}

/**
 * Haydovchi buyurtmani QAYTARADI — sabab (`DRIVER_RETURN_REASONS`) va
 * ixtiyoriy izoh («Boshqa» da majburiy). Hammasi ixtiyoriy: eski ilova
 * bo'sh so'rov yuboradi va u ham ishlashi kerak.
 */
export class DriverReturnDto {
  @ApiPropertyOptional({ enum: DRIVER_RETURN_REASONS })
  @IsOptional()
  @IsIn(DRIVER_RETURN_REASONS as unknown as string[])
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/**
 * Haydovchi mijoz bilan YANGI vaqt kelishadi (kechikish / qo‘ng‘iroq).
 * Haydovchi biriktirilgan qoladi; ertaga surilsa bugungi reysdan o‘zi chiqadi.
 */
export class DriverRescheduleDto {
  @ApiProperty({ enum: ['pickup', 'delivery'] })
  @IsIn(['pickup', 'delivery'])
  leg: 'pickup' | 'delivery';

  @ApiProperty({ description: 'Oraliq boshi (ISO)' })
  @IsDateString()
  scheduledAt: string;

  @ApiPropertyOptional({ description: 'Oraliq oxiri (ISO)' })
  @IsOptional()
  @IsDateString()
  windowEnd?: string | null;

  @ApiPropertyOptional({ enum: ['exact', 'range', 'until', 'day'] })
  @IsOptional()
  @IsIn(['exact', 'range', 'until', 'day'])
  windowKind?: TimeWindowKind | null;

  @ApiPropertyOptional({ description: 'Qo‘shimcha izoh' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** Dispetcher biriktirgan buyurtmani qaytarish SO'ROVI (sabab majburiy). */
export class DriverReturnRequestDto {
  @ApiProperty({ enum: ['pickup', 'delivery'] })
  @IsIn(['pickup', 'delivery'])
  leg: 'pickup' | 'delivery';

  @ApiProperty({ enum: DRIVER_RETURN_REASONS })
  @IsIn(DRIVER_RETURN_REASONS as unknown as string[])
  reason: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** Buyurtmani boshqa haydovchiga berish so'rovi. */
export class OrderTransferCreateDto {
  @ApiProperty({ enum: ['pickup', 'delivery'] })
  @IsIn(['pickup', 'delivery'])
  leg: 'pickup' | 'delivery';

  @ApiProperty()
  @IsUUID()
  toDriverId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** «Bajarilmadi» — mijoz topilmadi. Sabab servisda tekshiriladi. */
export class VisitFailedDto {
  @IsString()
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
