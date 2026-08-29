import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { COMPANY_ASSIGNABLE_ROLES, UserRole } from '../../../common/enums';

export class CreateUserDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fullName: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone: string;

  @ApiProperty()
  @IsString()
  @MinLength(6)
  password: string;

  // Faqat korxona rollari: `super_admin` bu yerdan berilmaydi.
  @ApiProperty({ enum: COMPANY_ASSIGNABLE_ROLES })
  @IsIn(COMPANY_ASSIGNABLE_ROLES)
  role: UserRole;

  @ApiPropertyOptional({ description: 'Belgilangan oylik (oklad)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlySalary?: number;
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;

  @ApiPropertyOptional({ enum: COMPANY_ASSIGNABLE_ROLES })
  @IsOptional()
  @IsIn(COMPANY_ASSIGNABLE_ROLES)
  role?: UserRole;

  @ApiPropertyOptional()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Belgilangan oylik (oklad)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlySalary?: number;

  @ApiPropertyOptional({
    description: "IP telefoniyadagi ichki raqam (masalan '101')",
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  telephonyExtension?: string;
}
