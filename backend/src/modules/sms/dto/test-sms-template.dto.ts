import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Shablon namunasini sinab yuborish — matn faqat platforma namunasidan. */
export class TestSmsTemplateDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone!: string;

  @ApiProperty({
    description: 'Namunaning asl matni (`GET platform/sms/templates`)',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text!: string;

  /**
   * O'zgaruvchan qismlarning sinov qiymatlari (`vars` tartibida) — masalan
   * boshqa korxona nomi: Eskiz shu ko'rinishni o'tkazadimi, ko'rinsin.
   * Faqat shu joylar almashadi, qolgan matn namunadan.
   */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  vars?: string[];

  /**
   * Kod SMS'larida (korxona nomi o'zgarmas qism) boshqa korxona nomi bilan
   * sinash: matn shu nom bilan qayta tuziladi.
   */
  @ApiPropertyOptional({ example: 'EcoWash Navoiy' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  company?: string;
}
