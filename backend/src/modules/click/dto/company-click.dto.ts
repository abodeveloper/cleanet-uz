import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateCompanyClickSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  merchantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  serviceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  merchantUserId?: string;

  /** Bo‘sh = o‘zgartirmaslik; aniq bo‘sh satr o‘chirish uchun `clearSecret`. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  secretKey?: string;

  @ApiPropertyOptional({ description: 'Secret ni o‘chirish' })
  @IsOptional()
  @IsBoolean()
  clearSecret?: boolean;
}

export class OrderClickCheckoutDto {
  @ApiPropertyOptional({ description: 'Summa (bo‘sh = qoldiq)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount?: number;

  /** Olib kelish avansi — to‘lov turi ADVANCE, kassa topshirig‘iga tushmaydi. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  asAdvance?: boolean;
}

export class DebtClickCheckoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount: number;
}
