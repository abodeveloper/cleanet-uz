import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { RATE_EFFECTIVE_PATTERN } from '../../payroll/rate-change/rate-change-rules';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ServiceFulfillmentScope,
  ServiceUnitType,
} from '../../../common/enums';

/** Xizmat tavsifining eng ko'p uzunligi — bot javobi tor. */
export const SERVICE_DESCRIPTION_MAX = 500;

export class CreateServiceDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty()
  @IsNumber()
  pricePerUnit: number;

  @ApiPropertyOptional({
    description:
      'Joyida yuvish narxi (faqat «ikkalasi» doirasida). null — sex narxi bilan bir xil',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSitePricePerUnit?: number | null;

  @ApiProperty({ enum: ServiceUnitType })
  @IsEnum(ServiceUnitType)
  unitType: ServiceUnitType;

  @ApiPropertyOptional({
    enum: ServiceFulfillmentScope,
    description: 'Sex / joyida / ikkalasi',
  })
  @IsOptional()
  @IsEnum(ServiceFulfillmentScope)
  fulfillmentScope?: ServiceFulfillmentScope;

  @ApiPropertyOptional({ description: 'Yuvuvchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  washerRate?: number;

  @ApiPropertyOptional({ description: 'Qadoqlovchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagerRate?: number;

  @ApiPropertyOptional({
    description: 'Joyida yuvuvchiga shu xizmat uchun haq',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;

  @ApiPropertyOptional({
    description:
      "Mijozga qisqa tavsif (bot AI shundan aytadi). Bo'sh — tavsif yo'q",
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(SERVICE_DESCRIPTION_MAX)
  description?: string | null;
}

export class UpdateServiceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pricePerUnit?: number;

  @ApiPropertyOptional({
    description:
      'Joyida yuvish narxi (faqat «ikkalasi» doirasida). null — sex narxi bilan bir xil',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSitePricePerUnit?: number | null;

  @ApiPropertyOptional({ enum: ServiceUnitType })
  @IsOptional()
  @IsEnum(ServiceUnitType)
  unitType?: ServiceUnitType;

  @ApiPropertyOptional({ enum: ServiceFulfillmentScope })
  @IsOptional()
  @IsEnum(ServiceFulfillmentScope)
  fulfillmentScope?: ServiceFulfillmentScope;

  @ApiPropertyOptional({ description: 'Yuvuvchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  washerRate?: number;

  @ApiPropertyOptional({ description: 'Qadoqlovchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagerRate?: number;

  @ApiPropertyOptional({
    description: 'Joyida yuvuvchiga shu xizmat uchun haq',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    description:
      "Mijozga qisqa tavsif (bot AI shundan aytadi). Bo'sh — tavsif yo'q",
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(SERVICE_DESCRIPTION_MAX)
  description?: string | null;

  /**
   * Ish tarifi QACHONDAN amal qiladi: `now` | `tomorrow` | `YYYY-MM-DD`.
   * Berilmasa — ertadan (`resolveRateEffective`).
   */
  @ApiPropertyOptional({
    description: 'Ish tarifi qachondan: now | tomorrow | YYYY-MM-DD',
  })
  @IsOptional()
  @IsString()
  @Matches(RATE_EFFECTIVE_PATTERN)
  rateEffectiveFrom?: string;
}
