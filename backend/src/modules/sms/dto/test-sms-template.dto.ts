import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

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
}
