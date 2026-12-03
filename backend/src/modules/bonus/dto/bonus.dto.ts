import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { BONUS_LIMITS } from '../../../common/settings/bonus-program';
import {
  GIFT_REASONS,
  GIFT_REWARD_TYPES,
  type GiftReason,
  type GiftRewardType,
} from '../gift-rules';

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

/** Xodim mijozga sovg'a beradi (`CustomerGiftsService.give`). */
export class GiveGiftDto {
  @ApiProperty({ enum: ['discount', 'bonus'] })
  @IsIn(['discount', 'bonus'])
  kind: 'discount' | 'bonus';

  @ApiProperty({ enum: GIFT_REASONS })
  @IsIn(GIFT_REASONS)
  reason: GiftReason;

  /** Chegirma: foiz yoki so'm. */
  @ApiProperty({ required: false, enum: GIFT_REWARD_TYPES })
  @IsOptional()
  @IsIn(GIFT_REWARD_TYPES)
  rewardType?: GiftRewardType;

  /** Chegirma qiymati (foiz yoki so'm) yoki bonus summasi. */
  @ApiProperty()
  @IsInt()
  @Min(1)
  value: number;

  /** Chegirma necha kun amal qiladi (bonus — dastur muddati). */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  validDays?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  /** Ichki izoh — mijozga ko'rinmaydi. */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  /** Bot va Kabinetga xabar (standart yoqilgan). */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  notify?: boolean;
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

export class ScanCustomerQrDto {
  @ApiProperty({ description: 'Kabinet «Bonus» QR matni' })
  @IsString()
  @MaxLength(200)
  code!: string;
}
