import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateCustomerActiveDto {
  @ApiProperty({ description: 'true — faol, false — nofaol (arxiv)' })
  @IsBoolean()
  isActive: boolean;
}
