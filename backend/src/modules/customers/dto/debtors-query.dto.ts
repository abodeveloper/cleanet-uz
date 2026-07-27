import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, ValidateIf } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';

export class DebtorsQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['true'],
    description: "Faqat muddati o'tganlar",
  })
  @IsOptional()
  @IsIn(['true'])
  overdueOnly?: string;
}

export class UpdateDebtDueDto {
  // ISO sana yoki null (tozalash)
  @ApiPropertyOptional()
  @ValidateIf((o: { debtDueAt?: string | null }) => o.debtDueAt !== null)
  @IsOptional()
  @IsISO8601()
  debtDueAt?: string | null;
}
