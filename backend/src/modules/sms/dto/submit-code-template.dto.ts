import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Kod SMS matnini Eskiz'ga yuborish — matn faqat platforma namunasidan. */
export class SubmitCodeTemplateDto {
  @ApiProperty({
    description:
      'Kod namunasining asl matni (`GET platform/sms/templates/companies`)',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text!: string;
}
