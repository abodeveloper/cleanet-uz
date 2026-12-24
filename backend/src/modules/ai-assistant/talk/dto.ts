import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AssistantTurnDto } from '../dto/ask-assistant.dto';

export class StartTalkDto {
  @ApiPropertyOptional({ description: 'UI tili (uz-latn, uz-cyrl, ru, en)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  locale?: string;

  @ApiPropertyOptional({ description: 'Ovoz nomi (Kore, Puck, …)' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  voice?: string;

  @ApiPropertyOptional({ type: [AssistantTurnDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @ValidateNested({ each: true })
  @Type(() => AssistantTurnDto)
  history?: AssistantTurnDto[];
}

const MAX_TOKENS = 100_000_000;

/** Suhbat boshidan beri JAMI tokenlar (Google brauzerga shunday beradi). */
export class TalkUsageDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(MAX_TOKENS)
  textIn: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(MAX_TOKENS)
  audioIn: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(MAX_TOKENS)
  textOut: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(MAX_TOKENS)
  audioOut: number;
}

export class TalkBeatDto {
  @ApiPropertyOptional({ type: TalkUsageDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TalkUsageDto)
  usage?: TalkUsageDto;

  @ApiPropertyOptional({ description: 'Suhbat tugadi' })
  @IsOptional()
  @IsBoolean()
  end?: boolean;
}
