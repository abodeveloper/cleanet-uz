import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { COMPANY_ASSIGNABLE_ROLES, UserRole } from '../../../common/enums';

/** Bo'lim matni — bitta bo'lim uchun eng ko'p belgisi. */
export const RULE_BODY_MAX = 20000;

export class UpsertRuleSectionDto {
  @ApiPropertyOptional({ description: 'Bo‘lim sarlavhasi' })
  @IsOptional()
  @IsString()
  @Length(1, 200)
  title?: string;

  @ApiPropertyOptional({ description: 'Bo‘lim matni (cheklangan markdown)' })
  @IsOptional()
  @IsString()
  @Length(0, RULE_BODY_MAX)
  body?: string;

  @ApiPropertyOptional({
    description:
      'Bo‘lim kimga ko‘rinadi. Bo‘sh massiv — hammaga. Berilmasa shablon auditoriyasi qoladi.',
    enum: COMPANY_ASSIGNABLE_ROLES,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @IsIn(COMPANY_ASSIGNABLE_ROLES, { each: true })
  roles?: UserRole[];

  @ApiPropertyOptional({ description: 'Ro‘yxatdagi tartib raqami' })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateRuleSectionDto {
  @ApiProperty({ description: 'Bo‘lim sarlavhasi' })
  @IsString()
  @Length(1, 200)
  title: string;

  @ApiProperty({ description: 'Bo‘lim matni' })
  @IsString()
  @Length(1, RULE_BODY_MAX)
  body: string;

  @ApiPropertyOptional({ enum: COMPANY_ASSIGNABLE_ROLES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @IsIn(COMPANY_ASSIGNABLE_ROLES, { each: true })
  roles?: UserRole[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

class RuleOrderItemDto {
  @ApiProperty()
  @IsString()
  @Length(1, 64)
  key: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  sortOrder: number;
}

export class ReorderRulesDto {
  @ApiProperty({ type: [RuleOrderItemDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => RuleOrderItemDto)
  items: RuleOrderItemDto[];
}

export class AnnounceRulesDto {
  @ApiPropertyOptional({ description: 'Xodimlarga qo‘shimcha izoh' })
  @IsOptional()
  @IsString()
  @Length(0, 300)
  note?: string;
}

export class SetRuleHiddenDto {
  @ApiProperty()
  @IsBoolean()
  hidden: boolean;
}
