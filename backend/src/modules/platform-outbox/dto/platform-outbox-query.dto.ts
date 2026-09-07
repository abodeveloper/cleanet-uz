import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEnum,
  IsOptional,
  IsUUID,
  ArrayMaxSize,
} from 'class-validator';
import { OutboxStatus } from '../../../common/enums';
import { OutboxConsumer } from '../../../common/outbox/outbox-consumer';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class PlatformOutboxQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: OutboxStatus })
  @IsOptional()
  @IsEnum(OutboxStatus)
  status?: OutboxStatus;

  @ApiPropertyOptional({ enum: OutboxConsumer })
  @IsOptional()
  @IsEnum(OutboxConsumer)
  consumer?: OutboxConsumer;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  companyId?: string;
}

export class RetryOutboxDto {
  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  ids: string[];
}
