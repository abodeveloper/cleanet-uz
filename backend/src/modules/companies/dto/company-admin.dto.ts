import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  LOGIN_PHONE_PATTERN,
  normalizeLoginPhone,
} from '../../../common/utils/login-phone.util';
import { IsNotCommonPassword } from '../../../common/decorators/is-not-common-password.decorator';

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
  @Transform(({ value }) => normalizeLoginPhone(value))
  @IsString()
  @IsNotEmpty()
  @Matches(LOGIN_PHONE_PATTERN, {
    message: "Rahbar telefoni formati noto'g'ri (+998XXXXXXXXX)",
  })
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
  @IsNotCommonPassword()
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
  @IsNotCommonPassword()
  password?: string;
}
