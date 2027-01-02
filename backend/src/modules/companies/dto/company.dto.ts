import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNumber,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SubscriptionStatus } from '../../../common/enums';
import {
  LOGIN_PHONE_PATTERN,
  normalizeLoginPhone,
} from '../../../common/utils/login-phone.util';
import { IsNotCommonPassword } from '../../../common/decorators/is-not-common-password.decorator';

export class CreateCompanyDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ enum: SubscriptionStatus })
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  subscriptionStatus?: SubscriptionStatus;

  @ApiPropertyOptional({
    description:
      'Sinov muddati (kun). Berilmasa platforma sozlamasidagi qiymat. 0 = muddatsiz sinov.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  trialDays?: number;

  @ApiPropertyOptional({
    description:
      "Demo korxona — ma'lumotlari bilan istalgan payt o'chirish mumkin",
  })
  @IsOptional()
  @IsBoolean()
  isDemo?: boolean;

  @ApiPropertyOptional({ description: 'Birinchi korxona admini ismi' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  adminFullName?: string;

  @ApiProperty({ description: 'Korxona admini login telefoni' })
  @Transform(({ value }) => normalizeLoginPhone(value))
  @IsString()
  @IsNotEmpty()
  @Matches(LOGIN_PHONE_PATTERN, {
    message: "Rahbar telefoni formati noto'g'ri (+998XXXXXXXXX)",
  })
  adminPhone: string;

  @ApiPropertyOptional({
    description:
      "Bo'sh qoldirilsa vaqtinchalik parol avtomatik yaratiladi va javobda bir marta qaytariladi",
  })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @IsNotCommonPassword()
  adminPassword?: string;
}

export class UpdateCompanyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  // `subscriptionStatus` ATAYLAB yo'q: holat faqat `/subscriptions/*`
  // (renew/suspend/resume/cancel → `changeStatus`) orqali o'zgaradi. Bu yerdan
  // o'zgartirish to'xtatishda muddat soatini muzlatmas, tiklashda `is_active`
  // ni qaytarmas va rahbarga xabar yubormas edi (rad etilgan: shu yerda
  // `changeStatus` ni chaqirish — ikki eshik baribir qolardi).

  @ApiPropertyOptional({ description: 'Mijozlar uchun aloqa telefoni' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  /**
   * Platforma faqat O'CHIRA oladi (`false`) — hamma rahbar qulflanib
   * qolganda korxonani qutqarish uchun. Yoqish faqat rahbarning o'zida:
   * u o'z yuzini kiritgan bo'lishi shart.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  faceLoginRequired?: boolean;

  /**
   * Demo belgisi. Yoqish faqat obuna to'lamagan korxonada mumkin — aks holda
   * haqiqiy mijozni bir bosishda «o'chirsa bo'ladigan» qilib qo'yardi.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDemo?: boolean;

  /** AI yordamchi yoqiqmi — faqat platforma (super admin). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aiEnabled?: boolean;

  /**
   * Shu korxonaning oylik AI hisobi ($). `null` — platformadagi umumiy
   * qiymatga qaytarish; 0 — cheklanmagan.
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  aiMonthlyUsd?: number | null;

  /**
   * Shu korxonada bir kishiga kunlik savol maksimumi. `null` — platformadagi
   * umumiy qiymatga qaytarish; 0 — cheklanmagan.
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  aiDailyUserLimit?: number | null;

  /** Ovozli suhbat: bir kishiga kunlik daqiqa; 0 yoki `null` — o'chiq. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(600)
  aiTalkMinutes?: number | null;

  /** Super admin: korxona mijozlarga SMS yubora oladimi. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  smsAllowed?: boolean;

  /** Super admin: korxona Rahmat onlayn to'lovini ulay oladimi. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rahmatAllowed?: boolean;

  /**
   * Korxonaga alohida oylik SMS chegarasi (qismlar). `null` — platformadagi
   * umumiy qiymat; 0 — cheklanmagan.
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000)
  smsMonthlyLimit?: number | null;

  /** `at_cost` — hamma SMS balansdan tannarxda, chegarasiz (super admin). */
  @ApiPropertyOptional({ enum: ['included', 'at_cost'] })
  @IsOptional()
  @IsIn(['included', 'at_cost'])
  smsBilling?: 'included' | 'at_cost';

  /** Korxonaga SMS ustamasi, %; `null` — platformaniki (super admin). */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(500)
  smsMarkupPct?: number | null;

  /** Bir mijozga 30 kunda nechta xabarnoma SMS'i; `null` — platformaniki. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  smsPromoMonthlyMax?: number | null;
}
