import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { CUSTOMER_SMS_GROUP_KEYS } from '../../sms/customer-sms';

export class UpdateCustomerSmsDto {
  @ApiPropertyOptional({ description: 'Telegramsiz mijozga SMS yuborilsinmi' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  /** Telegramdagi mijozga ham SMS (aks holda faqat Telegramsizga). */
  @ApiPropertyOptional({
    description: 'Telegramdagi mijozga ham SMS yuborilsinmi',
  })
  @IsOptional()
  @IsBoolean()
  alsoTelegram?: boolean;

  /** SMS'dagi qisqa nom; bo'sh qator — asosiy nomga qaytish. */
  @ApiPropertyOptional({ description: 'SMS’dagi qisqa nom (bo‘sh — asosiy nom)' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  smsName?: string;

  /** Qaysi SMS guruhlari yuboriladi (`CUSTOMER_SMS_GROUPS`). */
  @ApiPropertyOptional({ type: [String], enum: CUSTOMER_SMS_GROUP_KEYS })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsIn(CUSTOMER_SMS_GROUP_KEYS, { each: true })
  groups?: string[];
}
