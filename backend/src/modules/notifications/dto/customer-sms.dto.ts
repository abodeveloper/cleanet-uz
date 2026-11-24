import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateCustomerSmsDto {
  @ApiProperty({ description: 'Telegramsiz mijozga SMS yuborilsinmi' })
  @IsBoolean()
  enabled: boolean;
}
