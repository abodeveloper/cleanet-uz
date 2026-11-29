import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateCustomerSmsOptOutDto {
  @ApiProperty({ description: 'Mijoz SMS olishdan voz kechganmi' })
  @IsBoolean()
  smsOptOut: boolean;
}

export class UpdateCustomerPromoSmsConsentDto {
  @ApiProperty({ description: 'Mijoz aksiya va yangilik SMS’iga rozimi' })
  @IsBoolean()
  consent: boolean;
}
