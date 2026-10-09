import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @IsNotEmpty({ message: 'Telefon raqam kiritilishi shart' })
  @Matches(/^\+?998\d{9}$/, { message: "Telefon raqam formati noto'g'ri" })
  phone: string;

  @ApiProperty({ example: 'parol123' })
  @IsString()
  @MinLength(6, { message: "Parol kamida 6 ta belgidan iborat bo'lishi kerak" })
  password: string;

  /**
   * Mijoz yuz sinovini (ikkinchi qadam) ko'rsata oladimi. Yuborilmasa va
   * korxonada yuz majburiy bo'lsa — «ilovani yangilang» (eski mobil ilova
   * token'siz javobni tushunmaydi).
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  faceCapable?: boolean;

  /**
   * Qurilma ro'yxati uchun («Faol qurilmalar»). Ixtiyoriy: eski mijoz
   * yubormaydi va platforma User-Agent dan aniqlanadi.
   */
  @ApiPropertyOptional({ enum: ['web', 'ios', 'android'] })
  @IsOptional()
  @IsIn(['web', 'ios', 'android'])
  clientPlatform?: 'web' | 'ios' | 'android';

  /** Mobil ilova yuboradi («iPhone 15 Pro»). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;
}

/** Ikkinchi qadam — kadrlar multipart fayl bo'lib keladi (`front`, `action`). */
export class FaceLoginDto {
  @ApiProperty()
  @IsUUID('4', { message: 'Tasdiqlash topilmadi' })
  challengeId: string;

  /** `LoginDto` dagi bilan bir xil — token shu qadamda beriladi. */
  @ApiPropertyOptional({ enum: ['web', 'ios', 'android'] })
  @IsOptional()
  @IsIn(['web', 'ios', 'android'])
  clientPlatform?: 'web' | 'ios' | 'android';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;
}
