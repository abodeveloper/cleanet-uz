import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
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
import { TELEGRAM_REPLY_MAX, TelegramChatService } from './telegram-chat.service';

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

@ApiTags('Murojaatlar')
@ApiBearerAuth()
@Controller('order-requests')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class TelegramChatController {
  constructor(private readonly chat: TelegramChatService) {}

  @Get(':id/telegram')
  @Roles(...HANDLERS)
  @ApiOperation({ summary: 'Murojaatdagi Telegram bot yozishmasi' })
  thread(@Param('id', ParseUUIDPipe) id: string) {
    return this.chat.thread(id);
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
  @ApiOperation({ summary: 'Telegram suhbatida AI ni to‘xtatish yoki qaytarish' })
  setAiMode(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TelegramAiModeDto) {
    return this.chat.setAiMode(id, dto.active);
  }
}
