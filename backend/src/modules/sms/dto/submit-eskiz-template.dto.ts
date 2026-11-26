import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Eskiz moderatsiyasiga yuboriladigan shablon — faqat platforma namunasi. */
export class SubmitEskizTemplateDto {
  @ApiProperty({ description: 'Namunaning asl matni (`GET platform/sms/templates`)' })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text!: string;
}
