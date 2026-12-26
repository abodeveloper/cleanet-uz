import { Transform } from 'class-transformer';
import {
  IsBooleanString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class NotificationsQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(String(value), 10))
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;

  // Kursor: shu ISO sanadan oldingi bildirishnomalar (infinite scroll uchun).
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsBooleanString()
  unreadOnly?: string;

  /** Operator qo'ng'iroqchasining yorlig'i; berilmasa — hammasi. */
  @IsOptional()
  @IsIn(['mine', 'shared'])
  tab?: 'mine' | 'shared';
}
