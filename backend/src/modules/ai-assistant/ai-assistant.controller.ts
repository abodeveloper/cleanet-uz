import { AssistantMemoryService } from './memory/assistant-memory.service';
import {
  ALERT_KINDS,
  AssistantAlertsService,
  type AlertKind,
} from './actions/assistant-alerts.service';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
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
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { ASSISTANT_ROLES } from './assistant-roles';
import { AiAssistantService } from './ai-assistant.service';
import {
  AskAssistantDto,
  AssistantFeedbackDto,
  ConfirmAssistantActionDto,
  SaveMemoryDto,
  SaveReminderDto,
  SnoozeReminderDto,
  SpeakAssistantDto,
} from './dto/ask-assistant.dto';
import {
  AZURE_TTS_VOICES,
  DEFAULT_GEMINI_TTS_VOICE,
  GEMINI_TTS_VOICES,
} from './llm/ai-tasks';
import { AssistantActionService } from './actions/assistant-action.service';
import { AiAssistantLogsQueryDto } from './dto/ai-assistant-logs-query.dto';
import { AiUsageService } from './llm/ai-usage.service';
import { AiAssistantLogService } from './ai-assistant-log.service';

@ApiTags('AI yordamchi')
@ApiBearerAuth()
@Controller('ai/assistant')
export class AiAssistantController {
  private readonly logger = new Logger(AiAssistantController.name);

  constructor(
    private readonly assistant: AiAssistantService,
    private readonly actions: AssistantActionService,
    private readonly usage: AiUsageService,
    private readonly logService: AiAssistantLogService,
    private readonly alerts: AssistantAlertsService,
    private readonly memory: AssistantMemoryService,
  ) {}

  @Post('ask')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'AI yordamchidan savol so‘rash' })
  ask(@Body() dto: AskAssistantDto, @CurrentUser() user: AuthUser) {
    return this.assistant.ask(dto, user);
  }

  /**
   * Xuddi `ask`, lekin javob tayyorlanayotganda BOSQICHLARNI ham yuboradi
   * (`text/event-stream`, har qator `data: {json}`): `stage` — server hozir
   * nima qilyapti, `delta` — javob matnining bo'lagi (`reset` — bo'laklar
   * bekor), oxirida `result` (o'sha `ask` javobi) yoki `error`.
   * Chat oynasi «Savolni tushunyapman → Buyurtmalarni ko'ryapman → Javobni
   * yozyapman» ni shundan chizadi. `ask` qoladi — mobil ilova uni ishlatadi.
   */
  @Post('ask/stream')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'AI yordamchidan savol — bosqichlar oqimi bilan' })
  async askStream(
    @Body() dto: AskAssistantDto,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    // Proksi (Caddy/nginx) oqimni yig'ib, oxirida bir yo'la bermasin.
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const send = (event: Record<string, unknown>) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    // «To'xtatish» / sahifa yopildi — keyingi model qadami ochilmaydi va
    // savol sanalmaydi (ilgari javob oxirigacha tayyorlanib, pul ketardi).
    const stop = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) stop.abort();
    });

    try {
      const result = await this.assistant.ask(
        dto,
        user,
        (stage) => send({ type: 'stage', ...stage }),
        {
          onText: (text) => send({ type: 'delta', text }),
          onReset: () => send({ type: 'reset' }),
          onUi: (ui) => send({ type: 'ui', ui }),
        },
        stop.signal,
      );
      send({ type: 'result', data: result });
    } catch (err) {
      send({ type: 'error', ...this.streamError(err) });
    } finally {
      if (!res.writableEnded) res.end();
    }
  }

  /** Sarlavha allaqachon yuborilgan — xato oqim ichida, odatiy shaklda. */
  private streamError(err: unknown): {
    status: number;
    message: string | string[];
    code?: string;
  } {
    if (err instanceof HttpException) {
      const body = err.getResponse();
      const obj =
        typeof body === 'object' && body !== null
          ? (body as { message?: string | string[]; code?: string })
          : {};
      // `code` ga tegishli maydonlar (AI chegarasi: `reason`, `limit`, `used`,
      // `scope`) ham o'tadi — ekran aniq sababni aytadi.
      const {
        message: _m,
        statusCode: _s,
        error: _e,
        ...extra
      } = obj as Record<string, unknown>;
      return {
        status: err.getStatus(),
        message: obj.message ?? (typeof body === 'string' ? body : err.message),
        ...(obj.code ? extra : {}),
      };
    }
    this.logger.error(
      `AI oqim xatosi: ${err instanceof Error ? err.stack : String(err)}`,
    );
    return {
      status: 500,
      message: 'AI javob bera olmadi. Qayta urinib ko‘ring.',
    };
  }

  /** Javobga 👍/👎 — faqat o'z savoli (servis tekshiradi). */
  @Post('feedback')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'AI javobini baholash (foydali / foydasiz)' })
  feedback(@Body() dto: AssistantFeedbackDto, @CurrentUser() user: AuthUser) {
    return this.logService.setFeedback(user, dto.logId, dto.rating, dto.note);
  }

  @Post('transcribe')
  // Bitta tsex bitta IP dan chiqadi, zaxira suhbatda har gap bitta so'rov.
  @Throttle({ default: { ttl: 60_000, limit: 40 } })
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

  @Post('speak')
  // Bitta tsex bitta IP dan chiqadi, zaxira suhbatda har gap bitta so'rov.
  @Throttle({ default: { ttl: 60_000, limit: 40 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Matnni ovozga aylantirish (TTS, tugma)' })
  async speak(
    @Body() dto: SpeakAssistantDto,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.assistant.speak(
      dto.text,
      dto.locale,
      dto.voice,
      user,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Speech-Model', result.model);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(result.audio);
  }

  @Get('voice-options')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'TTS yoqiqmi va qaysi ovozlar bor' })
  async voiceOptions(@CurrentUser() user: AuthUser) {
    const llm = await this.assistant.resolveVoiceEngines(user);
    // Ovozlar ro'yxati TTS provayderiga bog'liq: Azure — Madina/Sardor,
    // Gemini — Kore/Puck/… (engine.model Gemini'da ovoz emas, model nomi).
    const geminiTts = llm.tts?.provider === 'gemini';
    return {
      ttsReady: Boolean(llm.tts),
      speechReady: Boolean(llm.speech),
      voices: geminiTts ? GEMINI_TTS_VOICES : AZURE_TTS_VOICES,
      defaultVoice: geminiTts
        ? DEFAULT_GEMINI_TTS_VOICE
        : (llm.tts?.model ?? AZURE_TTS_VOICES[0]),
    };
  }

  /**
   * AI taklif qilgan amalni TASDIQLASH. Rollar `ask` dan tor: amal
   * taklif qilinadigan rollar (`ASSISTANT_ACTION_ROLES`), aniq huquq
   * servisning o‘zida.
   */
  @Post('actions/confirm')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  // Hamma xodim: eslatma (`remind_me`) yuvuvchi va haydovchiga ham. Har amal
  // turi bo'yicha rol servisda (`ASSISTANT_ACTION_ROLES`) QAYTA tekshiriladi.
  // Ilgari bu yerda 4 rol edi — haydovchi «Bajarish» bossa 403 olardi.
  @Roles(...ASSISTANT_ROLES)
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

  /** Xodim «eslab qol» deganlari — faqat o'ziniki. */
  @Get('memories')
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'AI men haqimda nimani eslab turadi' })
  listMemories(@CurrentUser() user: AuthUser) {
    return this.memory.list(user);
  }

  @Post('memories')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Xotiraga gap qo‘shish' })
  async addMemory(@Body() dto: SaveMemoryDto, @CurrentUser() user: AuthUser) {
    await this.memory.add(dto.text, user);
    return { ok: true };
  }

  @Delete('memories/:id')
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Xotiradan o‘chirish' })
  async removeMemory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.memory.remove(id, user);
    return { ok: true };
  }

  /** Xodimning AI orqali qo'ygan ochiq eslatma va kuzatuvlari. */
  @Get('alerts')
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Mening eslatma va kuzatuvlarim' })
  listAlerts(@CurrentUser() user: AuthUser) {
    return this.alerts.list(user);
  }

  @Post('alerts/reminder')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'O‘ziga eslatma qo‘yish (ro‘yxatdan)' })
  async addReminder(
    @Body() dto: SaveReminderDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.alerts.addReminder(dto, user);
    return { ok: true };
  }

  /** Matn va vaqt — faqat o'ziniki, hali yuborilmagani. */
  @Patch('alerts/reminder/:id')
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Eslatmani tahrirlash' })
  async updateReminder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveReminderDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.alerts.updateReminder(id, dto, user);
    return { ok: true };
  }

  /** Kelgan eslatmani keyinroq yana eslatish — faqat o'ziga kelgani. */
  @Post('alerts/reminder/:id/snooze')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Eslatmani keyinga surish' })
  async snoozeReminder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SnoozeReminderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { dueAt: await this.alerts.snooze(id, dto.minutes, user) };
  }

  /** O'chirish — faqat o'ziniki (servis `user_id` bilan cheklaydi). */
  @Delete('alerts/:kind/:id')
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Eslatma yoki kuzatuvni o‘chirish' })
  async removeAlert(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (!(ALERT_KINDS as readonly string[]).includes(kind)) {
      throw new BadRequestException('Noma’lum tur');
    }
    await this.alerts.remove(kind as AlertKind, id, user);
    await this.actions.forget(id, user);
    return { ok: true };
  }

  /** Xodimning o'z bugungi AI holati — «Bugun 3 / 15 savol». */
  @Get('usage/me')
  @Roles(...ASSISTANT_ROLES)
  @ApiOperation({ summary: 'Mening bugungi AI savollarim va chegaram' })
  myUsage(@CurrentUser() user: AuthUser) {
    return this.usage.quota(user);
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
