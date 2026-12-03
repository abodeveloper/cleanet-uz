import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { BONUS_LIMITS } from '../../../common/settings/bonus-program';

const L = BONUS_LIMITS;

export class UpdateBonusProgramDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsInt()
  @Min(L.cashbackPercent.min)
  @Max(L.cashbackPercent.max)
  cashbackPercent: number;

  @ApiProperty()
  @IsInt()
  @Min(L.maxPayPercent.min)
  @Max(L.maxPayPercent.max)
  maxPayPercent: number;

  @ApiProperty()
  @IsInt()
  @Min(L.validMonths.min)
  @Max(L.validMonths.max)
  validMonths: number;

  @ApiProperty()
  @IsInt()
  @Min(L.gift.min)
  @Max(L.gift.max)
  kabinetGift: number;

  @ApiProperty()
  @IsInt()
  @Min(L.gift.min)
  @Max(L.gift.max)
  birthdayGift: number;
}

export class GrantBonusDto {
  @ApiProperty({ description: "So'm, butun" })
  @IsInt()
  @Min(1_000)
  @Max(L.gift.max)
  amount: number;

  /** Sabab — mijoz tarixida ham ko'rinadi («Kechikkan buyurtma uchun»). */
  @ApiProperty()
  @IsString()
  @Length(3, 200)
  note: string;
}

export class CustomerAppBonusUseDto {
  @ApiProperty()
  @IsBoolean()
  use: boolean;
}

export class CustomerAppBirthDateDto {
  @ApiProperty({ example: '1990-05-14' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;
}
