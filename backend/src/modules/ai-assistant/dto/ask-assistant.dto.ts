import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  REMINDER_REPEATS,
  type ReminderRepeat,
} from '../actions/reminder-rules';
import { CARD_STATES, type CardState } from '../actions/card-result';
import { ASSISTANT_PAGES_MAX } from '../tools/assistant-nav-links';

/** Javobdagi tasdiq kartasi nima bo'ldi — bosildimi, bekor qilindimi. */
export class AssistantCardResultDto {
  @ApiProperty({ enum: CARD_STATES })
  @IsIn(CARD_STATES)
  state: CardState;

  @ApiPropertyOptional({ description: 'Amal turi (`assign_driver` …)' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  type?: string;

  @ApiPropertyOptional({
    description:
      'Natija («Buyurtma № 45 ochildi») yoki kutayotgan karta nima haqida (`about`)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  text?: string;
}

export class AssistantTurnDto {
  @ApiProperty({ enum: ['user', 'assistant'] })
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant';

  @ApiProperty({ description: 'Xabar matni' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text: string;

  @ApiPropertyOptional({
    description:
      'Javobda tilga olingan narsalar (havola nomlari: «Buyurtma #12», mijoz ismi) — keyingi savol «unga…» deb davom etsa kerak',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  refs?: string[];

  @ApiPropertyOptional({
    description: 'Shu javobdagi tasdiq kartalarining holati',
    type: [AssistantCardResultDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => AssistantCardResultDto)
  cards?: AssistantCardResultDto[];
}

export class AssistantFeedbackDto {
  @ApiProperty({ description: 'Javob jurnali yozuvi (`logId`)' })
  @IsUUID()
  logId: string;

  @ApiProperty({ enum: [1, -1], description: '1 — foydali, -1 — foydasiz' })
  @IsIn([1, -1])
  rating: 1 | -1;

  @ApiPropertyOptional({ description: '👎 da: nima noto‘g‘ri edi' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class AssistantPageDto {
  @ApiProperty({ example: '/tasks', description: 'Sahifa yo‘li' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  href: string;

  @ApiProperty({ example: 'Vazifalar', description: 'Menyudagi nomi' })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  label: string;
}

export class ConfirmAssistantActionDto {
  @ApiProperty({ description: 'Tasdiq kartasidagi imzolangan taklif' })
  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  token: string;
}

export class SpeakAssistantDto {
  @ApiProperty({ description: 'O‘qiladigan matn (AI javobi)' })
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  text: string;

  @ApiPropertyOptional({ description: 'UI locale (uz-latn, ru, en…)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  locale?: string;

  @ApiPropertyOptional({
    description: 'Azure ovoz: uz-UZ-MadinaNeural | uz-UZ-SardorNeural',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  voice?: string;
}

export class AskAssistantDto {
  @ApiProperty({
    example: 'Buyurtmani yetkazishga qanday tayyorlayman?',
    description: 'Xodim savoli (max 1000 belgi)',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  message: string;

  @ApiPropertyOptional({
    example: '/orders',
    description: 'Joriy sahifa yo‘li (kontekst)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  pagePath?: string;

  @ApiPropertyOptional({
    description:
      'Mijoz vizual blokni (OpenUI Lang: KPI, grafik, jadval) chiza oladi — faqat web yuboradi',
  })
  @IsOptional()
  @IsBoolean()
  richUi?: boolean;

  @ApiPropertyOptional({
    example: 'uz-latn',
    description: 'Javob tili (uz-latn, uz-cyrl, ru, en)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  locale?: string;

  @ApiPropertyOptional({
    description:
      'Oldingi suhbat (multi-turn kontekst, oxirgi bir nechta xabar)',
    type: [AssistantTurnDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => AssistantTurnDto)
  history?: AssistantTurnDto[];

  @ApiPropertyOptional({
    description:
      'Foydalanuvchi menyusidagi sahifalar (sidebar bilan bir manbadan). ' +
      'Server rolga qarab qayta filtrlaydi; berilmasa serverdagi zaxira ro‘yxat ishlatiladi.',
    type: [AssistantPageDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ASSISTANT_PAGES_MAX)
  @ValidateNested({ each: true })
  @Type(() => AssistantPageDto)
  pages?: AssistantPageDto[];
}

/** Doimiy xotiraga gap qo'shish (ro'yxatdan). */
export class SaveMemoryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  text: string;
}

/** Eslatma — ro'yxatdagi oynadan (qo'yish va tahrirlash). */
export class SaveReminderDto {
  @IsString()
  @MaxLength(300)
  text: string;

  @IsDateString()
  dueAt: string;

  /** `null` — bir marta. Berilmasa (eski mijoz) takror o'zgarmaydi. */
  @IsOptional()
  @IsIn(REMINDER_REPEATS)
  repeat?: ReminderRepeat | null;
}

export class SnoozeReminderDto {
  @IsInt()
  @Min(5)
  @Max(24 * 60)
  minutes: number;
}
