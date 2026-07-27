import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { FinancialAuditEntityType } from '../../../common/enums';

export class FinancialAuditQueryDto {
  @ApiPropertyOptional({ enum: FinancialAuditEntityType })
  @IsOptional()
  @IsEnum(FinancialAuditEntityType)
  entityType?: FinancialAuditEntityType;

  @ApiPropertyOptional({ description: 'Nechta yozuv (max 200)', default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
