import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { LEAD_STAGES, type LeadStage } from '../lead-pipeline';
import { FOLLOW_UP_DEFER_REASONS } from '../../../common/enums';
import {
  ORDER_REQUEST_DECLINE_REASONS,
  ORDER_REQUEST_SOURCES,
  type OrderRequestDeclineReason,
  type OrderRequestSource,
} from '../../../entities/customer-order-request.entity';

import {
  INBOX_ACTIVE,
  type InboxListView,
  INBOX_CHANNELS,
  INBOX_SCOPES,
  INBOX_VIEWS,
  LEGACY_INBOX_VIEWS,
  type InboxScope,
  type InboxChannel,
} from '../request-inbox';

export class OrderRequestsQueryDto extends PaginationQueryDto {
  /** `open` — ochiq (qo'ng'iroq kutmoqda), `closed` — ko'rib chiqilgan. */
  @ApiPropertyOptional({ enum: ['open', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'closed'])
  view?: 'open' | 'closed';

  /** Lead bosqichi (`LEAD_STAGES`) — berilsa `view` o'rniga. */
  @ApiPropertyOptional({ enum: LEAD_STAGES })
  @IsOptional()
  @IsIn([...LEAD_STAGES])
  stage?: LeadStage;

  /** Faqat shu xodim mas'ul bo'lganlar («Meniki») — controller to'ldiradi. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mine?: string;

  /** Manba bo'yicha (`ORDER_REQUEST_SOURCES`); bo'sh — hammasi. */
  @ApiPropertyOptional({ enum: ORDER_REQUEST_SOURCES })
  @IsOptional()
  @IsIn([...ORDER_REQUEST_SOURCES])
  source?: OrderRequestSource;
}

/**
 * Qo'ng'iroq natijasi. «Kelishildi» bu yerda YO'Q: u buyurtma formasiga
 * olib boradi va so'rov buyurtma saqlanganda o'zi yopiladi.
 */
export class OrderRequestOutcomeDto {
  @ApiProperty({
    enum: ['no_answer', 'callback', 'declined', 'not_order', 'fake'],
  })
  @IsIn(['no_answer', 'callback', 'declined', 'not_order', 'fake'])
  result: 'no_answer' | 'callback' | 'declined' | 'not_order' | 'fake';

  @ApiPropertyOptional({ description: "Qayta qo'ng'iroq vaqti (callback)" })
  @IsOptional()
  @IsDateString()
  callbackAt?: string;

  @ApiPropertyOptional({
    enum: FOLLOW_UP_DEFER_REASONS,
    description: '«Keyinroq» sababi (callback)',
  })
  @IsOptional()
  @IsIn([...FOLLOW_UP_DEFER_REASONS])
  deferReason?: string;

  @ApiPropertyOptional({ enum: ORDER_REQUEST_DECLINE_REASONS })
  @IsOptional()
  @IsIn([...ORDER_REQUEST_DECLINE_REASONS])
  declineReason?: OrderRequestDeclineReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  /**
   * Ismi noma'lum odam — operator gaplashib bildi. Faqat `name_unknown`
   * belgili odamga yoziladi (tanish mijoz bu yerdan qayta nomlanmaydi).
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  customerName?: string;
}

/** Shu odamning boshqa ochiq murojaatini shu murojaatga qo'shish. */
export class OrderRequestMergeDto {
  @ApiProperty()
  @IsUUID()
  otherId: string;
}

export class OrderRequestPhoneDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @MaxLength(32)
  phone: string;
}

/**
 * «Qo'ng'iroq keldi» — raqam bo'yicha murojaatni ochish. `requestId` berilsa
 * operator «Shu odam» ni tanlagan: raqam o'sha raqamsiz murojaatga bog'lanadi.
 */
export class OrderRequestCallStartDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @MaxLength(32)
  phone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  requestId?: string;
}

/** «Natijalar» → qaytmagan mijozga qo'ng'iroq rejalashtirish. */
export class OrderRequestPlanCallDto {
  @ApiProperty()
  @IsUUID()
  customerId: string;
}

export class OrderRequestPlanCallsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  customerIds: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class OrderRequestMatchDto {
  /** `true` — shu odam; `false` — boshqa odam, bog'lanish olinadi. */
  @ApiProperty()
  @IsBoolean()
  confirm: boolean;
}

/** «Murojaatlar» ro'yxati (`request-inbox.ts`). */
export class OrderRequestInboxQueryDto {
  @ApiPropertyOptional({
    enum: [INBOX_ACTIVE, ...INBOX_VIEWS, ...LEGACY_INBOX_VIEWS],
  })
  @IsOptional()
  @IsIn([INBOX_ACTIVE, ...INBOX_VIEWS, ...LEGACY_INBOX_VIEWS])
  view?: InboxListView | (typeof LEGACY_INBOX_VIEWS)[number];

  /** Nechta qator («Yana ko'rsatish» shuni oshiradi). */
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  /** Kimniki: meniki, mas'ulsiz yoki hammasi. */
  @ApiPropertyOptional({ enum: INBOX_SCOPES })
  @IsOptional()
  @IsIn([...INBOX_SCOPES])
  scope?: InboxScope;

  @ApiPropertyOptional({ enum: Object.keys(INBOX_CHANNELS) })
  @IsOptional()
  @IsIn(Object.keys(INBOX_CHANNELS))
  channel?: InboxChannel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  /** Mas'ul bo'yicha: xodim id si yoki `none` — mas'ulsiz («Jamoa» dan «Ko'rish»). */
  @ApiPropertyOptional({ description: "Xodim id si yoki 'none'" })
  @IsOptional()
  @Matches(
    /^(none|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i,
  )
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

/** Murojaatga eslatma. */
export class OrderRequestReminderDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  text: string;

  @ApiProperty({ description: 'ISO vaqt' })
  @IsDateString()
  dueAt: string;
}

export class OrderRequestAssignDto {
  @ApiProperty()
  @IsUUID()
  userId: string;
}
