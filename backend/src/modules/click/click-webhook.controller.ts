import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/roles.decorator';
import {
  ClickWebhookService,
  type ClickWebhookBody,
} from './click-webhook.service';

/**
 * Click SHOP API — Prepare va Complete bitta URL.
 * Kabinetga: POST https://api…/click/webhook
 */
@ApiExcludeController()
@Controller('click')
export class ClickWebhookController {
  constructor(private readonly click: ClickWebhookService) {}

  @Public()
  @Post('webhook')
  @HttpCode(200)
  // Chegara KENG: throttle 429 qaytaradi, Click esa uni «to'lov o'tmadi» deb
  // o'qiydi va tranzaksiyani orqaga qaytaradi. Click uzilishidan keyingi
  // qayta urinishlar to'dasi 180/daqiqaga tegib, haqiqiy to'lovni yo'qotardi.
  // Imzosiz so'rov MD5 dan narigi o'tmaydi, ya'ni bu yer arzon.
  @Throttle({ default: { ttl: 60_000, limit: 1200 } })
  handle(@Body() body: ClickWebhookBody, @Req() req: { body?: unknown }) {
    // Ba'zi middleware formni boshqa joyga qo'yishi mumkin — zaxira.
    const payload =
      body && Object.keys(body).length > 0
        ? body
        : ((req.body as ClickWebhookBody) ?? {});
    return this.click.handle(payload);
  }
}
