import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SendEskizTestSmsDto {
  @ApiProperty({
    example: '+998901234567',
    description: 'SMS oluvchi (O‘zbekiston raqami)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone!: string;
}
