import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateCustomerBlacklistDto {
  @ApiProperty({ description: 'Qora ro‘yxat holati' })
  @IsBoolean()
  isBlacklisted: boolean;
}
