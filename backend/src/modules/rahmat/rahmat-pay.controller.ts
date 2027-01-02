import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public, Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import { TenantService } from '../../common/services/tenant.service';
import { RahmatPayService, type RahmatOpenResult } from './rahmat-pay.service';
import type { RahmatCallbackBody } from './rahmat.util';

/** Mijoz ko'radigan sahifa: tili noma'lum, shuning uchun ikkala tilda. */
const PAGE: Record<
  Exclude<RahmatOpenResult['kind'], 'redirect'>,
  [string, string, string, string]
> = {
  paid: [
    'To‘lov qabul qilingan',
    'Bu to‘lov allaqachon tushgan. Qayta to‘lash shart emas.',
    'Оплата получена',
    'Этот платёж уже поступил. Платить ещё раз не нужно.',
  ],
  gone: [
    'Havola endi amalda emas',
    'To‘lov so‘rovi yopilgan. Buyurtma holatini korxonadan so‘rang.',
    'Ссылка больше не действует',
    'Запрос на оплату закрыт. Уточните заказ у компании.',
  ],
  unavailable: [
    'To‘lov sahifasi ochilmadi',
    'Birozdan keyin havolani qayta oching. Hisobingizdan pul yechilmadi.',
    'Страница оплаты не открылась',
    'Откройте ссылку ещё раз чуть позже. Деньги не списаны.',
  ],
};

function page([uz, uzText, ru, ruText]: [
  string,
  string,
  string,
  string,
]): string {
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${uz}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 Inter,system-ui,sans-serif;background:#f5f7f6;color:#14201b}main{max-width:22rem;margin:1rem;padding:1.5rem;background:#fff;border-radius:16px}h1{font-size:1.2rem;margin:0 0 .4rem}p{margin:0;color:#55635d}div+div{margin-top:1.25rem}</style></head><body><main><div><h1>${uz}</h1><p>${uzText}</p></div><div lang="ru"><h1>${ru}</h1><p>${ruText}</p></div></main></body></html>`;
}

@ApiExcludeController()
@Controller('rahmat')
export class RahmatPayController {
  constructor(
    private readonly rahmat: RahmatPayService,
    private readonly tenant: TenantService,
  ) {}

  /** QR, SMS va botdagi havola shu yerga keladi. */
  @Public()
  @Get('pay/:paymentId')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  async pay(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Res() res: Response,
  ) {
    const r = await this.rahmat.open(paymentId);
    if (r.kind === 'redirect') return res.redirect(302, r.url);
    return res
      .status(r.kind === 'unavailable' ? 503 : 200)
      .type('html')
      .send(page(PAGE[r.kind]));
  }

  /** Multicard «callback (success)». Chegara keng: 429 — Rahmat uchun «to'lov o'tmadi». */
  @Public()
  @Post('callback')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 1200 } })
  callback(@Body() body: RahmatCallbackBody) {
    return this.rahmat.callback(body ?? {});
  }

  @Get('issues')
  @UseGuards(RolesGuard)
  @Roles(UserRole.COMPANY_ADMIN)
  issues() {
    return this.rahmat.issues(this.tenant.requireCompanyId());
  }

  @Post('issues/:paymentId/resolve')
  @HttpCode(200)
  @UseGuards(RolesGuard)
  @Roles(UserRole.COMPANY_ADMIN)
  resolveIssue(@Param('paymentId', ParseUUIDPipe) paymentId: string) {
    return this.rahmat.resolveIssue(this.tenant.requireCompanyId(), paymentId);
  }

  @Post('issues/:paymentId/confirm')
  @HttpCode(200)
  @UseGuards(RolesGuard)
  @Roles(UserRole.COMPANY_ADMIN)
  confirmIssue(@Param('paymentId', ParseUUIDPipe) paymentId: string) {
    return this.rahmat.confirmIssue(this.tenant.requireCompanyId(), paymentId);
  }
}
