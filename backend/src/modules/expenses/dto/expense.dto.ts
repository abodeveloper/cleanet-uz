import { MAX_MONEY_AMOUNT, MAX_MONEY_MESSAGE } from '../../../common/constants/money';
import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Max,
  Min,
} from 'class-validator';
import {
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
} from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import { IsUploadPath } from '../../../common/decorators/is-upload-path.decorator';

export class CreateExpenseDto {
  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount: number;

  @ApiProperty({ enum: ExpenseCategory })
  @IsEnum(ExpenseCategory)
  category: ExpenseCategory;

  @ApiPropertyOptional({
    enum: ExpensePaidBy,
    description:
      "Kim to'lagan: company_cash (kassa) yoki employee (xodim cho'ntagi). Default: rolga qarab.",
  })
  @IsOptional()
  @IsEnum(ExpensePaidBy)
  paidBy?: ExpensePaidBy;

  @ApiPropertyOptional({
    description:
      "Cho'ntaktan to'lagan xodim (paidBy=employee). Default: yaratuvchi.",
  })
  @IsOptional()
  @IsUUID()
  payerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({
    description:
      'Qaysi buyum uchun (masalan yo‘qolgan gilam uchun tovon). Bog‘lanish ' +
      'yo‘qotish hisobotida ishlatiladi.',
  })
  @IsOptional()
  @IsUUID()
  orderItemId?: string;

  @ApiPropertyOptional({
    description:
      '«Yopilgan kunni tuzatish»: shu yopishga tegishli, unutilgan chiqim. ' +
      'Naqdga tegmaydi — o‘sha kunning kamomadini izohlaydi.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'Yopilgan kun noto‘g‘ri' })
  cashCloseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUploadPath()
  @MaxLength(500)
  receiptUrl?: string;

  @ApiPropertyOptional({ description: 'Chiqim sanasi (ISO). Default: hozir' })
  @IsOptional()
  @IsISO8601()
  spentAt?: string;

  @ApiPropertyOptional({
    description: 'Korxona puli qayerdan to‘landi (kassa, karta, bank). Bo‘sh — tasdiqlovchining kassasidan naqd.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'Pul joyi noto‘g‘ri' })
  sourcePlaceId?: string | null;
}

export class UpdateExpenseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount?: number;

  @ApiPropertyOptional({ enum: ExpenseCategory })
  @IsOptional()
  @IsEnum(ExpenseCategory)
  category?: ExpenseCategory;

  @ApiPropertyOptional({ enum: ExpensePaidBy })
  @IsOptional()
  @IsEnum(ExpensePaidBy)
  paidBy?: ExpensePaidBy;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  payerId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUploadPath()
  @MaxLength(500)
  receiptUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  spentAt?: string;

  @ApiPropertyOptional({
    description: 'Korxona puli qayerdan to‘landi (kassa, karta, bank). Bo‘sh — tasdiqlovchining kassasidan naqd.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'Pul joyi noto‘g‘ri' })
  sourcePlaceId?: string | null;
}

export class RejectExpenseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/**
 * Jamlanma so'rovi — faqat sana oralig'i. Ro'yxat filtrlari (holat,
 * kategoriya) bu yerda ATAYLAB yo'q: kartalar «shu davrda umuman qancha»
 * degan savolga javob beradi, ro'yxatning joriy kesimiga emas.
 */
export class ExpensesSummaryQueryDto extends DateRangeQueryDto {}

export class ExpensesListQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: ExpenseStatus })
  @IsOptional()
  @IsEnum(ExpenseStatus)
  status?: ExpenseStatus;

  @ApiPropertyOptional({ enum: ExpenseCategory })
  @IsOptional()
  @IsEnum(ExpenseCategory)
  category?: ExpenseCategory;

  /** Kim to'ladi — rahbar navbati faqat cho'ntak chiqimi (`employee`). */
  @ApiPropertyOptional({ enum: ExpensePaidBy })
  @IsOptional()
  @IsEnum(ExpensePaidBy)
  paidBy?: ExpensePaidBy;

  /** Faqat rahbar hali ko'rib chiqmagan (o'tgan) chiqimlar. */
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  needsCheck?: boolean;
}

/** Kassir: rahbar yozgan chiqim uchun kassadan pul berildimi. */
export class CashAckExpenseDto {
  @ApiProperty({ description: 'true — pul berildi, false — berilmadi (rad)' })
  @IsBoolean()
  accept!: boolean;

  @ApiPropertyOptional({ description: 'Rad etishda majburiy' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/** Rahbar chiqimni KEYIN ko'rib chiqadi (kassa hisobiga ta'sir qilmaydi). */
export class CheckExpenseDto {
  @ApiProperty({ enum: ['ok', 'error', 'unjustified'] })
  @IsIn(['ok', 'error', 'unjustified'], { message: 'Natija noto‘g‘ri' })
  result!: 'ok' | 'error' | 'unjustified';

  @ApiPropertyOptional({ description: '«Xato yozuv» va «Asossiz sarf» da majburiy' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
