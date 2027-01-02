import { MAX_MONEY_AMOUNT, MAX_MONEY_MESSAGE } from '../../../common/constants/money';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { MoneyPlaceKind, OwnerMovementKind } from '../../../common/enums';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Max,
  Min,
} from 'class-validator';

/** Kassadan kassaga (yoki bankka) pul topshirish. */
export class CreateMoneyTransferDto {
  @ApiProperty({ description: 'Qaysi kassadan' })
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  fromPlaceId!: string;

  @ApiProperty({ description: 'Qaysi kassaga' })
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  toPlaceId!: string;

  @ApiProperty({ example: 500000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(1, { message: "Summa musbat bo'lishi kerak" })
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ description: 'Mijoz kaliti — qayta yuborilsa takror yaratilmaydi' })
  @IsOptional()
  @IsUUID('4', { message: 'So‘rov kaliti noto‘g‘ri' })
  requestId?: string;
}

/**
 * Rad etish — pul bo'yicha NIZO: «pul kelmadi» yoki «summa boshqacha».
 * Sababsiz rad etilsa topshirgan odam nima bo'lganini bilmaydi.
 */
export class RejectMoneyTransferDto {
  @ApiProperty({ description: 'Rad etish sababi' })
  @IsString()
  @IsNotEmpty({ message: 'Rad etish sababini yozing' })
  @MaxLength(500)
  note!: string;
}

export class MoneyTransfersQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'history'] })
  @IsOptional()
  @IsIn(['pending', 'history'])
  scope?: 'pending' | 'history';
}

/** Karta: nomi («Humo •1234»), egasi (ixtiyoriy), arxiv. */
export class SaveCardDto {
  @ApiProperty({ example: 'Humo •1234' })
  @IsString()
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional({ description: 'Karta kimning qo‘lida (ixtiyoriy)' })
  @IsOptional()
  @IsUUID('4', { message: 'Xodim noto‘g‘ri' })
  userId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

/** Boshlang'ich qoldiq (0 — olib tashlash). */
export class SetOpeningDto {
  @ApiProperty({ example: 1500000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount!: number;
}

/** Rahbar pul oldi / kiritdi. */
export class CreateOwnerMovementDto {
  @ApiProperty({ enum: OwnerMovementKind })
  @IsEnum(OwnerMovementKind)
  kind!: OwnerMovementKind;

  @ApiProperty({ description: 'Pul qayerdan olindi / qayerga kiritildi' })
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  placeId!: string;

  @ApiProperty({ example: 2000000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0.01, { message: "Summa 0 dan katta bo'lishi kerak" })
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CancelOwnerMovementDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'Bekor qilish sababini yozing' })
  @MaxLength(500)
  reason!: string;
}

/** Click → bank tushumi: bankka tushgan summa va ushlangan komissiya. */
export class ClickSettlementDto {
  @ApiPropertyOptional({ enum: [MoneyPlaceKind.CLICK, MoneyPlaceKind.RAHMAT] })
  @IsOptional()
  @IsIn([MoneyPlaceKind.CLICK, MoneyPlaceKind.RAHMAT])
  kind?: MoneyPlaceKind.CLICK | MoneyPlaceKind.RAHMAT;

  @ApiProperty({ description: 'Bankka tushgan summa', example: 980000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  received!: number;

  @ApiPropertyOptional({ description: 'Click ushlagan komissiya', example: 20000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: "Komissiya raqam bo'lishi kerak" })
  @Min(0)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  fee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** «Rahbar kassasidagi pul sexdagi qutidami?» — ha (o'tkaziladi) yoki yo'q. */
export class OwnerMoveHintDto {
  @ApiProperty({ description: 'true — pul qutida (Asosiy kassaga topshiriladi)' })
  @IsBoolean()
  inDrawer!: boolean;
}

/** Smena topshirish: ketayotgan kassir sanagan pul (farq bo'lsa sabab majburiy). */
export class CountCashShiftDto {
  @ApiProperty({ description: 'Qaysi kassa' })
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  placeId!: string;

  @ApiProperty({ example: 850000 })
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  countedCash!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CashShiftQueryDto {
  @ApiProperty()
  @IsUUID('4', { message: 'Kassa noto‘g‘ri' })
  placeId!: string;
}

export class RejectCashShiftDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'Rad etish sababini yozing' })
  @MaxLength(500)
  note!: string;
}
