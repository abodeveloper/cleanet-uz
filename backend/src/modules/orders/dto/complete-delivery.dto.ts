import { IsOptional, ValidateNested } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { CollectPaymentDto } from '../../payments/dto/payment.dto';

export class CompleteDeliveryDto {
  @ApiPropertyOptional({ type: CollectPaymentDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CollectPaymentDto)
  payment?: CollectPaymentDto;
}
