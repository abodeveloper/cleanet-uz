import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { CustomerBotAiReplyService } from './customer-bot-ai-reply.service';
import { LeadBriefService } from './lead-brief.service';
import {
  TELEGRAM_REPLY_MAX,
  TelegramChatService,
} from './telegram-chat.service';

/** Murojaat bilan ishlaydiganlar — «Murojaatlar» sahifasi bilan bir xil. */
const HANDLERS = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN];

class TelegramReplyDto {
  @IsString()
  @MaxLength(TELEGRAM_REPLY_MAX)
  text: string;
}

class TelegramAiModeDto {
  @IsBoolean()
  active: boolean;
}

class LeadBriefDto {
  /** Operator ekranining tili; notanishi — o'zbek lotin (`briefLang`). */
  @IsString()
  @MaxLength(16)
  locale: string;
}

@ApiTags('Murojaatlar')
@ApiBearerAuth()
@Controller('order-requests')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class TelegramChatController {
  constructor(
    private readonly chat: TelegramChatService,
    private readonly ai: CustomerBotAiReplyService,
    private readonly briefs: LeadBriefService,
  ) {}

  @Get(':id/telegram')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Murojaatdagi Telegram bot yozishmasi' })
  thread(@Param('id', ParseUUIDPipe) id: string) {
    return this.chat.thread(id);
  }

  @Get(':id/telegram/media/:messageId')
  @Roles(...HANDLERS)
  @ApiOperation({
    summary: 'Mijoz yuborgan rasm, ovoz yoki video (saqlanmaydi)',
  })
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @Header('Cache-Control', 'private, max-age=3600')
  async media(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ): Promise<StreamableFile> {
    const f = await this.chat.media(id, messageId);
    return new StreamableFile(f.body, {
      type: f.type,
      disposition: f.disposition,
      length: f.body.length,
    });
  }

  @Post(':id/ai-brief')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({
    summary: 'AI: yozishmadan qoralama va qisqa mazmun (mijozga yuborilmaydi)',
  })
  brief(@Param('id', ParseUUIDPipe) id: string, @Body() dto: LeadBriefDto) {
    return this.briefs.refresh(id, dto.locale);
  }

  @Post(':id/telegram/ai-draft')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'AI javob qoralamasi (mijozga yuborilmaydi)' })
  async draft(@Param('id', ParseUUIDPipe) id: string) {
    return this.ai.operatorDraft(await this.chat.openChat(id));
  }

  @Post(':id/telegram')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Telegram botdagi mijozga javob yozish' })
  reply(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TelegramReplyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.chat.reply(id, dto.text, user.userId);
  }

  @Post(':id/telegram/ai')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(...HANDLERS)
  @ApiOperation({
    summary: 'Telegram suhbatida AI ni to‘xtatish yoki qaytarish',
  })
  setAiMode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TelegramAiModeDto,
  ) {
    return this.chat.setAiMode(id, dto.active);
  }
}
