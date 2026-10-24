import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { AiAssistantService } from './ai-assistant.service';
import {
  AskAssistantDto,
  ConfirmAssistantActionDto,
} from './dto/ask-assistant.dto';
import { AssistantActionService } from './actions/assistant-action.service';
import { AiAssistantLogsQueryDto } from './dto/ai-assistant-logs-query.dto';

@ApiTags('AI yordamchi')
@ApiBearerAuth()
@Controller('ai/assistant')
export class AiAssistantController {
  constructor(
    private readonly assistant: AiAssistantService,
    private readonly actions: AssistantActionService,
  ) {}

  @Post('ask')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  )
  @ApiOperation({ summary: 'AI yordamchidan savol so‘rash' })
  ask(@Body() dto: AskAssistantDto, @CurrentUser() user: AuthUser) {
    return this.assistant.ask(dto, user);
  }

  /**
   * AI taklif qilgan amalni TASDIQLASH. Rollar `ask` dan tor: amal
   * taklif qilinadigan rollar (`ASSISTANT_ACTION_ROLES`), aniq huquq
   * servisning o‘zida.
   */
  @Post('actions/confirm')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Roles(
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: 'AI yordamchi taklif qilgan amalni bajarish' })
  confirmAction(
    @Body() dto: ConfirmAssistantActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.actions.confirm(dto.token, user);
  }

  @Post('test')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Gemini ulanishini sinash (super admin)' })
  test() {
    return this.assistant.testConnection();
  }

  @Get('logs')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'AI savollar jurnali (super admin)' })
  logs(@Query() query: AiAssistantLogsQueryDto) {
    return this.assistant.findLogs(query);
  }

  @Get('logs/stats')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'AI savollar statistikasi (super admin)' })
  stats() {
    return this.assistant.getLogStats();
  }
}
