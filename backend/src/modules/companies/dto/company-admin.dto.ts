import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * Korxonaga rahbar tayinlash (super admin).
 *
 * Rahbari yo'q korxona — o'lik korxona: unga hech kim kira olmaydi va xodim
 * ham qo'sha olmaydi. Bu holat korxona qo'lda yaratilganda yoki yagona rahbar
 * o'chirilganda yuzaga keladi, shuning uchun platforma darajasida tuzatish
 * yo'li bo'lishi shart.
 */
export class CreateCompanyAdminDto {
  @ApiProperty({ description: 'Rahbar login telefoni' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone: string;

  @ApiPropertyOptional({ description: "Ism (bo'sh bo'lsa korxona nomidan)" })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({
    description: "Bo'sh qoldirilsa vaqtinchalik parol avtomatik yaratiladi",
  })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password?: string;
}

/** Rahbar parolini tiklash — telefoni yo'qolgan/parolini unutgan holat uchun. */
export class ResetCompanyAdminPasswordDto {
  @ApiPropertyOptional({
    description: "Qaysi rahbar (bo'sh bo'lsa — birinchi faol rahbar)",
  })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({
    description: "Bo'sh qoldirilsa vaqtinchalik parol avtomatik yaratiladi",
  })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password?: string;
}
