import { Type } from 'class-transformer';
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
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CustomerSegment, CustomerSource } from '../../../common/enums';
import {
  CLIENT_PIN_SOURCES,
  type ClientPinSource,
} from '../../../common/utils/pin-source.util';

export class CreateCustomerDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fullName: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phoneNumber: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneNumber2?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: 'Mo‘ljal (qavat, eshik, belgi…)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressDetails?: string;

  /** `null` — profil tanlanmagan. */
  @ApiPropertyOptional({ enum: CustomerSegment, nullable: true })
  @IsOptional()
  @IsEnum(CustomerSegment)
  segment?: CustomerSegment | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isBlacklisted?: boolean;

  @ApiProperty({ enum: CustomerSource })
  @IsEnum(CustomerSource)
  source: CustomerSource;

  @ApiPropertyOptional()
  @ValidateIf((dto: CreateCustomerDto) => dto.source === CustomerSource.MANUAL)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  sourceNote?: string;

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

  @ApiPropertyOptional({ enum: CLIENT_PIN_SOURCES, description: 'Nuqta manbasi' })
  @IsOptional()
  @IsIn(CLIENT_PIN_SOURCES)
  locationSource?: ClientPinSource;
}

export class UpdateCustomerLocationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: 'Mo‘ljal (qavat, eshik, belgi…)' })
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

  @ApiPropertyOptional({ enum: CLIENT_PIN_SOURCES, description: 'Nuqta manbasi' })
  @IsOptional()
  @IsIn(CLIENT_PIN_SOURCES)
  locationSource?: ClientPinSource;
}

export class UpdateCustomerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneNumber2?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: 'Mo‘ljal (qavat, eshik, belgi…)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressDetails?: string;

  /** `null` — profil tanlanmagan. */
  @ApiPropertyOptional({ enum: CustomerSegment, nullable: true })
  @IsOptional()
  @IsEnum(CustomerSegment)
  segment?: CustomerSegment | null;

  @ApiPropertyOptional({ enum: CustomerSource })
  @IsOptional()
  @IsEnum(CustomerSource)
  source?: CustomerSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sourceNote?: string | null;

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

  @ApiPropertyOptional({ enum: CLIENT_PIN_SOURCES, description: 'Nuqta manbasi' })
  @IsOptional()
  @IsIn(CLIENT_PIN_SOURCES)
  locationSource?: ClientPinSource;
}

export class MergeCustomerDto {
  /** O'chadigan (qo'shiladigan) karta. */
  @ApiProperty()
  @IsUUID()
  otherId: string;
}
