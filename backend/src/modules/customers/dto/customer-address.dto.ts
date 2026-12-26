import {
  IsIn,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  CLIENT_PIN_SOURCES,
  type ClientPinSource,
} from '../../../common/utils/pin-source.util';
import type { CustomerAddressLabel } from '../../../entities/customer-address.entity';

/** Xodim qo'shadigan manzil; nuqta ixtiyoriy (telefonda faqat matn aytiladi). */
export class CustomerAddressDto {
  @IsIn(['home', 'work', 'other'])
  label: CustomerAddressLabel;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  name?: string | null;

  @IsString()
  @MaxLength(300)
  address: string;

  @IsOptional()
  @IsLatitude()
  lat?: number | null;

  @IsOptional()
  @IsLongitude()
  lng?: number | null;

  @IsOptional()
  @IsIn(CLIENT_PIN_SOURCES)
  pinSource?: ClientPinSource | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  entrance?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  floor?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  apartment?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  landmark?: string | null;
}
