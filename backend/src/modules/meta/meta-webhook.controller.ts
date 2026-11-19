import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Logger,
  Post,
  Query,
  Req,
  UnauthorizedException,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Public } from '../../common/decorators/roles.decorator';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { InstagramInboxService } from './instagram-inbox.service';
import {
  describeWebhook,
  validSignature,
  verifyChallenge,
} from './meta-webhook-rules';

/**
 * Meta (Instagram) webhook. Ochiq marshrut — tenant yo'q, himoya imzo:
 * App Secret super admin sozlamasida («Sozlamalar → Meta»).
 *
 * Direct xabari «Murojaatlar» ga tushadi (`InstagramInboxService`);
 * logga faqat tuzilishi yoziladi (xabar matni emas).
 */
@ApiExcludeController()
@Controller('meta')
export class MetaWebhookController {
  private readonly logger = new Logger(MetaWebhookController.name);

  constructor(
    private readonly platform: PlatformSettingsService,
    private readonly inbox: InstagramInboxService,
  ) {}

  @Get('webhook')
  @Public()
  async verify(@Query() query: Record<string, unknown>) {
    const cfg = await this.platform.getMetaConfig();
    const challenge = verifyChallenge(query, cfg.verifyToken);
    if (challenge === null) {
      throw new ForbiddenException('Tekshiruv so‘zi mos emas');
    }
    // Meta faqat challenge'ning o'zini kutadi (JSON emas).
    return challenge;
  }

  @Post('webhook')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 600 } })
  async receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature?: string,
  ) {
    const cfg = await this.platform.getMetaConfig();
    if (!validSignature(req.rawBody, signature, cfg.appSecret)) {
      throw new UnauthorizedException('Imzo noto‘g‘ri');
    }
    this.logger.log(`Meta hodisasi: ${describeWebhook(req.body)}`);
    // Xato bo'lsa 500 — Meta qayta yuboradi, `mid` takrorni to'sadi.
    await this.inbox.handleWebhook(req.body);
    return { ok: true };
  }
}
