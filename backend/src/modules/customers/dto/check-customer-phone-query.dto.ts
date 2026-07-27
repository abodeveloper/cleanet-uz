import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CheckCustomerPhoneQueryDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phoneNumber: string;

  @ApiPropertyOptional({
    description: 'Tahrirlashda joriy mijozni hisobga olmaslik uchun',
  })
  @IsOptional()
  @IsUUID()
  excludeId?: string;
}
