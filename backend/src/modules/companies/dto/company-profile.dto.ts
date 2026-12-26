import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  NAVIGATION_APPS,
  type NavigationApp,
} from '../../../common/settings/navigation-app';
import { PRINT_LOCALES } from '../../../common/settings/print-locale';

export class UpdateCompanyProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({
    description: 'Mijozlar uchun aloqa telefoni (botda ko‘rinadi)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerPhone?: string;

  @ApiPropertyOptional({ description: 'Korxona manzili' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  // Kechish uchun maksimal summa (0 = kechish o'chirilgan)
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  waiverMaxAmount?: number;

  // Izohsiz kechish chegarasi (waiverCommentThreshold ≤ waiverMaxAmount)
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  waiverCommentThreshold?: number;

  // Yetkazishdan keyin avtomatik sifat baholash qo'ng'irog'i yoqilganmi
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  qualityCallEnabled?: boolean;

  /**
   * Va'da muddati (`promised_at`) turdan avtomatik hisoblansinmi.
   * O'chirilsa — eski xatti-harakat: sanani faqat operator qo'lda kiritadi.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoPromiseEnabled?: boolean;

  /**
   * Ichki tartib-qoidalar bo'limi ishlatilsinmi. O'chirilsa menyu bandi
   * yo'qoladi, marshrut yopiladi va AI yordamchi qoidalardan iqtibos
   * keltirmaydi. Matn O'CHIRILMAYDI — qayta yoqilsa joyida turadi.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  internalRulesEnabled?: boolean;

  /** Qo'shimcha ishlar hisobi: `{mode, discount, staffPercent}`. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  addonPricing?: Record<string, unknown>;

  /** Har gilamga QR yorliq; yoqilsa skanerlash majburiy. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  itemLabelsEnabled?: boolean;

  /** Olib ketishda imzolangan shartnoma rasmi majburiy. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  pickupContractRequired?: boolean;

  /** Yorliq va chek tili — korxona bo'yicha bitta. */
  @ApiPropertyOptional({ enum: PRINT_LOCALES })
  @IsOptional()
  @IsIn(PRINT_LOCALES)
  printLocale?: string;

  /** Xato yorliq kodi chegarasi. 0 — cheklov o'chiq. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  itemLabelBadLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  itemLabelBadWindowMinutes?: number;

  /**
   * Yuz orqali kirish majburiymi. Yoqish shartlari serverda: modellar
   * o'rnatilgan va yoqayotgan rahbarning o'z yuzi kiritilgan.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  faceLoginRequired?: boolean;

  /**
   * Sozlanadigan amal huquqlari: `{ "intake_confirm": ["packager", "washer"] }`.
   * Noma'lum amal/rol servisda tashlanadi; korxona rahbari doim qo'shiladi.
   */
  @ApiPropertyOptional({
    description: "Amal huquqlari — amal kodi bo'yicha rollar ro'yxati",
    example: { intake_confirm: ['packager', 'washer'] },
  })
  @IsOptional()
  @IsObject()
  actionPermissions?: Record<string, string[]>;

  /**
   * «Jismoniy joy» maydonlarining rejimi:
   * `{ "intake_location": "required", "packaging_rack": "off" }`.
   */
  @ApiPropertyOptional({
    description: 'Maydon rejimlari — off | optional | required',
    example: { intake_location: 'required', packaging_rack: 'off' },
  })
  @IsOptional()
  @IsObject()
  fieldRules?: Record<string, string>;

  /**
   * Vaqt qoidalari (soat/daqiqa):
   * `{ "drying_hours": 4, "reminder_first_minutes": 90 }`.
   */
  @ApiPropertyOptional({
    description: 'Vaqt qoidalari — quritish, eslatma va tezkor chegaralari',
    example: { drying_hours: 4, reminder_first_minutes: 90 },
  })
  @IsOptional()
  @IsObject()
  timingRules?: Record<string, number>;

  /**
   * Mijoz boti: buyurtma so'rovi, baho va mijozlar uchun ish vaqti.
   * Shakl serverda tozalanadi (`sanitizeCustomerBotSettings`).
   */
  @ApiPropertyOptional({
    example: {
      ordering: true,
      rating: true,
      hours: { days: [1, 2, 3, 4, 5, 6], open: 540, close: 1080 },
    },
  })
  @IsOptional()
  @IsObject()
  customerBotSettings?: Record<string, unknown>;

  /**
   * Mijozlar uchun qo'shimcha aloqa — telefonlar, Telegram, Instagram.
   * Shakl serverda tozalanadi (`sanitizeContactLinks`).
   */
  @ApiPropertyOptional({
    example: { phones: ['+998901234567'], telegram: 'navoiy_gilam', instagram: 'navoiy.gilam' },
  })
  @IsOptional()
  @IsObject()
  contactLinks?: Record<string, unknown>;

  /** Murojaatlarni operatorlarga tizim taqsimlaydi. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  leadAutoAssign?: boolean;

  /**
   * Voz kechish sabablari: `{ hidden: ['schedule'], own: [{ code?, name, hidden }] }`
   * (`mergeLeadDeclineReasons`).
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  leadDeclineReasons?: Record<string, unknown>;

  /** «Yo'l» tugmasi qaysi ilovani ochadi. */
  @ApiPropertyOptional({ enum: NAVIGATION_APPS })
  @IsOptional()
  @IsIn(NAVIGATION_APPS)
  navigationApp?: NavigationApp;

  /** Xizmat hududi: `{ radiusKm, outside }` — tozalash servisda. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  serviceArea?: Record<string, unknown>;

  /**
   * Korxona (sex) nuqtasi — mijoz botidagi «Aloqa» xaritasi va mijozlar
   * xaritasi uchun. `attendance_rules.location` ga yoziladi (bitta manba),
   * davomat doirasining radiusi saqlanadi. `null` — olib tashlash.
   */
  @ApiPropertyOptional({ example: { lat: 41.3054, lng: 69.2833 }, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsObject()
  workshopLocation?: { lat: number; lng: number } | null;

  /**
   * Sexning ish kalendari — hafta ish kunlari (1–7) va bayramlar. Davomat
   * sozlamasidagi bilan BIR ma'lumot (`work-calendar.ts`); faqat shu ikki
   * maydon yoziladi. Tayyor bo'lish muddati faqat ish kunlarini sanaydi.
   */
  @ApiPropertyOptional({
    example: { workDays: [1, 2, 3, 4, 5, 6], holidays: [{ date: '2027-01-01', name: 'Yangi yil' }] },
  })
  @IsOptional()
  @IsObject()
  workCalendar?: {
    workDays?: number[];
    holidays?: { date: string; name?: string }[];
  };

  /**
   * Qadoqlash javoni sxemasi:
   * matritsa — `{ "mode": "grid", "rows": 3, "columns": 4 }` (12 joy),
   * chiziqli — `{ "mode": "linear", "rows": 5 }` (A…E).
   * `{ "rows": 0 }` — sxema o'chirilgan, javon raqami erkin matn.
   */
  @ApiPropertyOptional({
    description: "Qadoqlash javoni sxemasi — matritsa yoki chiziqli",
    example: { mode: 'grid', rows: 3, columns: 4 },
  })
  @IsOptional()
  @IsObject()
  packagingRacks?: Record<string, unknown>;

  /**
   * Quritish joylari: `{ "rows": 5, "express": ["A", "B"] }` — A…E, ulardan
   * A va B «tezkor uchun». Ko'rinish har doim chiziqli, shuning uchun
   * `mode` yuborilmaydi. `{ "rows": 0 }` — sxema o'chirilgan.
   */
  @ApiPropertyOptional({
    description: "Quritish joylari — chiziqli sxema va tezkor belgilari",
    example: { rows: 5, express: ['A', 'B'] },
  })
  @IsOptional()
  @IsObject()
  dryingLocations?: Record<string, unknown>;

  /**
   * Sexdagi qabul joyi: `{ "rows": 4, "express": ["A"] }` — quritish
   * joylari bilan bir xil model (chiziqli + «tezkor uchun»).
   */
  @ApiPropertyOptional({
    description: "Tsexdagi qabul joylari — chiziqli sxema va tezkor belgilari",
    example: { rows: 4, express: ['A'] },
  })
  @IsOptional()
  @IsObject()
  intakeLocations?: Record<string, unknown>;

  /**
   * Ombor joylari: `{ "rows": 8 }` — chiziqli sxema. «Tezkor uchun»
   * belgisi yo'q: omborda tezlik tushunchasi qolmagan.
   */
  @ApiPropertyOptional({
    description: 'Ombor joylari — chiziqli sxema',
    example: { rows: 8 },
  })
  @IsOptional()
  @IsObject()
  warehouseLocations?: Record<string, unknown>;

  /**
   * Buyurtma tarixi necha kun saqlanadi. **0 = cheksiz** (standart).
   * Nazorat jurnallaridan alohida — tarix nizoda dalil bo'ladi.
   */
  @ApiPropertyOptional({ minimum: 0, maximum: 3650, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  orderHistoryRetentionDays?: number;

  /** Davomat belgilash surati necha kun saqlanadi (7–365). */
  @ApiPropertyOptional({ minimum: 7, maximum: 365, default: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(7)
  @Max(365)
  attendancePhotoRetentionDays?: number;

  /** Audit jurnallarini saqlash muddati (kun). Min 30, max 3650. */
  @ApiPropertyOptional({ minimum: 30, maximum: 3650, default: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3650)
  auditRetentionDays?: number;

  @ApiPropertyOptional({ description: 'Korxona mijoz boti username (@siz)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  telegramBotUsername?: string;

  @ApiPropertyOptional({
    description: 'Telegram bot description / bio (max 512)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  telegramBotDescription?: string;

  @ApiPropertyOptional({ description: 'BotFather token (bo‘sh = o‘chirish)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  telegramBotToken?: string;

  @ApiPropertyOptional({ description: 'Webhook secret (bo‘sh = o‘chirish)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  telegramWebhookSecret?: string;
}
