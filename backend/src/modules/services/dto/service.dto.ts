import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ServiceFulfillmentScope,
  ServiceUnitType,
} from '../../../common/enums';

export class CreateServiceDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty()
  @IsNumber()
  pricePerUnit: number;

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

  @ApiPropertyOptional({ description: "Yuvuvchiga shu xizmat uchun haq" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  washerRate?: number;

  @ApiPropertyOptional({ description: "Qadoqlovchiga shu xizmat uchun haq" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagerRate?: number;

  @ApiPropertyOptional({ description: 'Joyida yuvuvchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;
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

  @ApiPropertyOptional({ enum: ServiceUnitType })
  @IsOptional()
  @IsEnum(ServiceUnitType)
  unitType?: ServiceUnitType;

  @ApiPropertyOptional({ enum: ServiceFulfillmentScope })
  @IsOptional()
  @IsEnum(ServiceFulfillmentScope)
  fulfillmentScope?: ServiceFulfillmentScope;

  @ApiPropertyOptional({ description: "Yuvuvchiga shu xizmat uchun haq" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  washerRate?: number;

  @ApiPropertyOptional({ description: "Qadoqlovchiga shu xizmat uchun haq" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagerRate?: number;

  @ApiPropertyOptional({ description: 'Joyida yuvuvchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  isActive?: boolean;
}
