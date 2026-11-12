import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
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
import { AiUsageService } from './llm/ai-usage.service';

const ASSISTANT_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
] as const;

@ApiTags('AI yordamchi')
@ApiBearerAuth()
@Controller('ai/assistant')
export class AiAssistantController {
  constructor(
    private readonly assistant: AiAssistantService,
    private readonly actions: AssistantActionService,
    private readonly usage: AiUsageService,
  ) {}

  @Post('ask')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'AI yordamchidan savol so‘rash' })
  ask(@Body() dto: AskAssistantDto, @CurrentUser() user: AuthUser) {
    return this.assistant.ask(dto, user);
  }

  @Post('transcribe')
  @Throttle({ default: { ttl: 60_000, limit: 12 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Ovoz yozuvini matnga aylantirish (mikrofon)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        audio: { type: 'string', format: 'binary' },
        locale: { type: 'string' },
      },
      required: ['audio'],
    },
  })
  @UseInterceptors(
    FileInterceptor('audio', {
      storage: memoryStorage(),
      limits: { fileSize: 4 * 1024 * 1024 },
    }),
  )
  transcribe(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('locale') locale: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.assistant.transcribe(file, locale, user);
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
  @ApiOperation({ summary: 'AI provayder ulanishini sinash (super admin)' })
  test() {
    return this.assistant.testConnection();
  }

  @Get('logs')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'AI savollar jurnali (super admin)' })
  logs(@Query() query: AiAssistantLogsQueryDto) {
    return this.assistant.findLogs(query);
  }

  /** Rahbar: o‘z korxonasining shu oydagi sarfi (ulush va savollar, $ yo‘q). */
  @Get('usage/company')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Korxonaning shu oydagi AI sarfi (rahbar)' })
  companyUsage(@CurrentUser() user: AuthUser) {
    return this.usage.companyUsage(user.companyId!);
  }

  @Get('usage')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'AI sarfi korxonalar bo‘yicha, oy (super admin)' })
  usageByMonth(@Query('month') month?: string) {
    return this.usage.monthly(month);
  }

  @Get('logs/stats')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'AI savollar statistikasi (super admin)' })
  stats() {
    return this.assistant.getLogStats();
  }
}
