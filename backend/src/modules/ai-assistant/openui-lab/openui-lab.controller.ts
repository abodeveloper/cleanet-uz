import {
  Body,
  Controller,
  HttpException,
  Logger,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import type { Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { OpenUiLabService } from './openui-lab.service';

class OpenUiLabAskDto {
  @ApiProperty({ description: 'Sinov savoli' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  question!: string;
}

/**
 * Vaqtinchalik OpenUI sinovi. Menyuda yo‘q — faqat `/dev/openui`.
 * Asosiy AI chat endpointlariga tegmaydi.
 */
@ApiTags('OpenUI lab (sinov)')
@ApiBearerAuth()
@Controller('ai/openui-lab')
export class OpenUiLabController {
  private readonly logger = new Logger(OpenUiLabController.name);

  constructor(private readonly lab: OpenUiLabService) {}

  @Post('ask/stream')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Roles(UserRole.COMPANY_ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'OpenUI sinov — oqimli javob' })
  async askStream(
    @Body() dto: OpenUiLabAskDto,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const send = (event: Record<string, unknown>) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      const result = await this.lab.ask(dto.question, user, {
        onText: (text) => send({ type: 'delta', text }),
        onReset: () => send({ type: 'reset' }),
      });
      send({ type: 'result', data: result });
    } catch (err) {
      send({ type: 'error', ...this.streamError(err) });
    } finally {
      if (!res.writableEnded) res.end();
    }
  }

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
      `OpenUI lab xatosi: ${err instanceof Error ? err.stack : String(err)}`,
    );
    return {
      status: 500,
      message: 'Sinov javob bermadi. Qayta urinib ko‘ring.',
    };
  }
}
