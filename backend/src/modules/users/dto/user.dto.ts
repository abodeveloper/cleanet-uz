import {
  Matches,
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
import { IsNotCommonPassword } from '../../../common/decorators/is-not-common-password.decorator';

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
  @IsNotCommonPassword()
  password: string;

  // Faqat korxona rollari: `super_admin` bu yerdan berilmaydi.
  @ApiProperty({ enum: COMPANY_ASSIGNABLE_ROLES })
  @IsIn(COMPANY_ASSIGNABLE_ROLES)
  role: UserRole;

  /**
   * Ishga kirgan kun (YYYY-MM-DD). Berilmasa — bugun. Asosiy maosh shu
   * kundan hisoblanadi, tizimga kiritilgan kundan emas.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana YYYY-MM-DD shaklida bo‘lsin' })
  startedOn?: string;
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
  @IsNotCommonPassword()
  password?: string;

  @ApiPropertyOptional({ enum: COMPANY_ASSIGNABLE_ROLES })
  @IsOptional()
  @IsIn(COMPANY_ASSIGNABLE_ROLES)
  role?: UserRole;

  @ApiPropertyOptional()
  @IsOptional()
  isActive?: boolean;

  // `monthlySalary` ATAYLAB yo'q: oklad faqat kompensatsiya rejasidan
  // o'zgaradi (`PATCH /payroll/plans/:workerId`). Bu yerda qabul
  // qilinganda tarif tarixi yozilmas, audit tushmas va to'lanmagan ish
  // haqi saqlanmas edi — ya'ni bir xil raqamning ikkita yozuv yo'li bor
  // edi va ularning biri jimgina noto'g'ri ishlardi.

  @ApiPropertyOptional({
    description: "IP telefoniyadagi ichki raqam (masalan '101')",
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  telephonyExtension?: string;
}
