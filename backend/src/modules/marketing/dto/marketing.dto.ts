import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  MARKETING_CHANNELS,
  type MarketingChannel,
} from '../../../entities/marketing-campaign.entity';

export class CreateCampaignDto {
  @ApiProperty({ example: 'Instagram — noyabr' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: MARKETING_CHANNELS })
  @IsIn([...MARKETING_CHANNELS])
  channel: MarketingChannel;

  @ApiPropertyOptional({ description: 'Reklama uchun alohida raqam (+998…)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneNumber?: string | null;
}

export class UpdateCampaignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: MARKETING_CHANNELS })
  @IsOptional()
  @IsIn([...MARKETING_CHANNELS])
  channel?: MarketingChannel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneNumber?: string | null;

  @ApiPropertyOptional({ description: 'Tugagan reklama' })
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class CreateSpendDto {
  @ApiProperty({ example: '2026-11-19' })
  @IsISO8601({ strict: true })
  spentOn: string;

  @ApiProperty({ example: 500000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(10_000_000_000)
  amount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class LinkAdDto {
  /** Meta reklama ID si (Ads Manager → reklama → ID). */
  @ApiProperty()
  @IsString()
  @MaxLength(64)
  adId: string;
}
