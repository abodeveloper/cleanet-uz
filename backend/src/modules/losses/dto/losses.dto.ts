import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import { LossCaseOutcome } from '../../../common/enums';

/**
 * Ro'yxat BO'LIMI — ombor sahifasidagi ajratma bilan bir xil naqsh.
 *
 * Odatiy bo'lim — OCHIQ ishlar: sahifaga kirgan odamning savoli «hozir
 * nima hal qilinmagan?». Yopilganlari vaqt o'tgani sari to'planib, ochiq
 * ishni ko'mib tashlardi.
 */
export enum LossListSection {
  OPEN = 'open',
  CLOSED = 'closed',
  ALL = 'all',
}

export class LossListQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({ enum: LossListSection, default: LossListSection.OPEN })
  @IsOptional()
  @IsEnum(LossListSection)
  section?: LossListSection;

  @ApiPropertyOptional({ enum: LossCaseOutcome })
  @IsOptional()
  @IsEnum(LossCaseOutcome)
  outcome?: LossCaseOutcome;

  @ApiPropertyOptional({ description: 'Buyurtma raqami, mijoz yoki buyum kodi' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  search?: string;
}

/**
 * Ishni YOPISH.
 *
 * `outcome` va `conclusion` — MAJBURIY, pul esa hech qachon emas. Aynan shu
 * qoida tufayli «tekshirildi, hech kim aybdor emas» degan qaror endi
 * «hali hech kim qaramagan» dan farq qiladi: ilgari ikkalasi ham pul 0
 * bo'lgani uchun «hal qilinmagan» bo'lib ko'rinardi.
 *
 * «Topildi» / «xato yozuv» bu yerdan QABUL QILINMAYDI — ular buyum
 * oqimidan yopiladi; DTO ham shu ikki natijani rad etadi (servis
 * himoyasiga qo'shimcha).
 */
export class ResolveLossCaseDto {
  @ApiProperty({
    enum: [LossCaseOutcome.COMPENSATED, LossCaseOutcome.WRITTEN_OFF],
    description:
      '«Topildi» va «xato yozuv» bu yerdan yopilmaydi — ular buyumning O‘ZINI o‘zgartiradi va buyum amallari orqali qilinadi.',
  })
  @IsIn([LossCaseOutcome.COMPENSATED, LossCaseOutcome.WRITTEN_OFF])
  outcome: LossCaseOutcome.COMPENSATED | LossCaseOutcome.WRITTEN_OFF;

  @ApiProperty({ description: 'Xulosa — nima aniqlandi va nima qilindi' })
  @IsString()
  @Length(3, 2000)
  conclusion: string;
}

/**
 * Yopilgan ishni QAYTA OCHISH — tovon/jarima tuzatish uchun.
 *
 * Faqat qo'lda yopilgan natijalar (`compensated` / `written_off`).
 * «Topildi» va «xato yozuv» buyum oqimidan yopilgan — ularni bu yerda
 * ochish gilamni yana «yo'qolgan ish»ga qaytargan bo'lardi.
 */
export class ReopenLossCaseDto {
  @ApiProperty({ description: 'Nega qayta ochilmoqda' })
  @IsString()
  @Length(3, 2000)
  reason: string;
}
