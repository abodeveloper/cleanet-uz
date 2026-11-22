import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { RATING_REASONS } from '../../../common/settings/customer-bot';
import { COMPLAINT_RESOLUTIONS } from '../../../entities/quality-complaint.entity';

export class QualityComplaintsQueryDto {
  @ApiPropertyOptional({ enum: ['open', 'resolved', 'all'] })
  @IsOptional()
  @IsIn(['open', 'resolved', 'all'])
  status?: 'open' | 'resolved' | 'all';
}

export class AssignComplaintDto {
  /** Berilmasa — o'zi oladi. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class ResolveComplaintDto {
  @ApiProperty({ enum: COMPLAINT_RESOLUTIONS })
  @IsIn([...COMPLAINT_RESOLUTIONS])
  resolution: (typeof COMPLAINT_RESOLUTIONS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @ApiPropertyOptional({ enum: RATING_REASONS })
  @IsOptional()
  @IsIn([...RATING_REASONS])
  reason?: string;
}

export class ReopenComplaintDto {
  @ApiProperty()
  @IsString()
  @MaxLength(2000)
  note: string;
}
