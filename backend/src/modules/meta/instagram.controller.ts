import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { InstagramConnectService } from './instagram-connect.service';
import { InstagramConversationsService } from './instagram-conversations.service';
import {
  CONVERSATION_VIEWS,
  NOTE_TEXT_MAX,
  type ConversationView,
} from './instagram-conversations-rules';
import { InstagramThreadService } from './instagram-thread.service';

/** Murojaat bilan ishlaydiganlar — «Murojaatlar» sahifasi bilan bir xil. */
const HANDLERS = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN];

class InstagramConnectDto {
  @IsString()
  @MaxLength(2048)
  code: string;

  @IsString()
  @MaxLength(1024)
  state: string;
}

class InstagramAiDto {
  @IsBoolean()
  enabled: boolean;
}

class InstagramAiModeDto {
  @IsBoolean()
  active: boolean;
}

class InstagramSendDto {
  @IsString()
  @MaxLength(2000)
  text: string;
}

class ConversationsQueryDto {
  @IsOptional()
  @IsIn(CONVERSATION_VIEWS as unknown as string[])
  view?: ConversationView;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

class OrderRequestNoteDto {
  @IsString()
  @MaxLength(NOTE_TEXT_MAX)
  text: string;
}

class QuickRepliesDto {
  @IsArray()
  items: unknown[];
}

@ApiTags('Instagram')
@ApiBearerAuth()
@Controller()
@UseGuards(RolesGuard, ActionPermissionGuard)
export class InstagramController {
  constructor(
    private readonly connect: InstagramConnectService,
    private readonly threads: InstagramThreadService,
    private readonly conversations: InstagramConversationsService,
  ) {}

  @Get('instagram/conversations')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: '«Yozishmalar» — suhbatlar ko‘rinish bo‘yicha' })
  listConversations(
    @Query() query: ConversationsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.conversations.list(query.view ?? 'waiting', user.userId, {
      q: query.q,
      page: query.page,
    });
  }

  @Get('instagram/conversations/counts')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: '«Yozishmalar» ko‘rinishlari soni (menyu belgisi)' })
  conversationCounts(@CurrentUser() user: AuthUser) {
    return this.conversations.countsForTenant(user.userId);
  }

  @Get('instagram/quick-replies')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Tez javoblar' })
  quickReplies() {
    return this.conversations.quickReplies();
  }

  @Put('instagram/quick-replies')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Tez javoblarni saqlash' })
  saveQuickReplies(@Body() dto: QuickRepliesDto) {
    return this.conversations.saveQuickReplies(dto.items);
  }

  @Get('order-requests/:id/notes')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Murojaatdagi ichki izohlar' })
  notes(@Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.listNotes(id);
  }

  @Post('order-requests/:id/notes')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Ichki izoh yozish (mijozga ko‘rinmaydi)' })
  addNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderRequestNoteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.conversations.addNote(id, dto.text, user.userId);
  }

  @Get('instagram/accounts')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Korxonaning ulangan Instagram hisoblari' })
  status() {
    return this.connect.status();
  }

  @Patch('instagram/ai')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Instagram AI agentini yoqish / o‘chirish' })
  setAi(@Body() dto: InstagramAiDto) {
    return this.connect.setAiEnabled(dto.enabled);
  }

  @Post('instagram/connect-url')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Meta ulash oynasi havolasi' })
  connectUrl(@CurrentUser() user: AuthUser) {
    return this.connect.connectUrl(user.userId);
  }

  @Post('instagram/connect')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Meta qaytargan kod bilan hisobni ulash' })
  connectAccount(
    @Body() dto: InstagramConnectDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.connect.connect(dto.code, dto.state, user.userId);
  }

  @Delete('instagram/accounts/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Instagram hisobini uzish' })
  disconnect(@Param('id', ParseUUIDPipe) id: string) {
    return this.connect.disconnect(id);
  }

  @Get('order-requests/:id/instagram')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Murojaatdagi Instagram suhbati' })
  thread(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.threads.thread(id, user.role === UserRole.COMPANY_ADMIN);
  }

  @Post('order-requests/:id/instagram/ai')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Suhbatda AI ni to‘xtatish yoki AI ga qaytarish' })
  setAiMode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstagramAiModeDto,
  ) {
    return this.threads.setAiMode(id, dto.active);
  }

  @Post('order-requests/:id/instagram')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Instagram Direct orqali javob yozish' })
  send(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstagramSendDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.threads.send(id, dto.text, user.userId);
  }
}
