import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Logger,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/roles.decorator';
import type { RawWebhookRequest } from './providers/telephony-provider.interface';
import { TelephonyService } from './telephony.service';

/**
 * Provayderdan keladigan qo'ng'iroq hodisalari.
 *
 * Autentifikatsiyasiz (`@Public`) — provayder JWT yubora olmaydi. Himoya ikki
 * qatlamli: URL'dagi maxfiy token korxonani aniqlaydi, imzo esa so'rov
 * haqiqatan provayderdan kelganini isbotlaydi.
 */
@ApiExcludeController()
@Controller('telephony/webhook')
export class TelephonyWebhookController {
  private readonly logger = new Logger(TelephonyWebhookController.name);

  constructor(private readonly telephony: TelephonyService) {}

  /**
   * Provayder webhook URL'ini saqlashdan oldin GET bilan tekshiradi
   * (Zadarma: `zd_echo`). Kutilgan qiymat qaytarilmasa URL saqlanmaydi.
   */
  @Public()
  @Get(':token')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  async verify(
    @Param('token') token: string,
    @Query() query: Record<string, unknown>,
  ): Promise<string> {
    const { adapter } = await this.telephony.resolveByWebhookToken(token);
    const challenge = adapter.resolveChallenge({
      headers: {},
      body: {},
      query,
      path: this.webhookPath(token),
    });
    return challenge?.challenge ?? 'ok';
  }

  @Public()
  @Post(':token')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 300 } })
  async handle(
    @Param('token') token: string,
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
    @Headers() headers: Record<string, string | undefined>,
  ): Promise<string | { ok: true }> {
    const { company, adapter, credentials } =
      await this.telephony.resolveByWebhookToken(token);

    const request: RawWebhookRequest = {
      headers,
      body: body ?? {},
      query: query ?? {},
      path: this.webhookPath(token),
    };

    // Tekshiruv so'rovi POST bilan ham kelishi mumkin — imzosiz javob beramiz.
    const challenge = adapter.resolveChallenge(request);
    if (challenge) {
      return challenge.challenge;
    }

    // Avval tahlil qilamiz. Tanilmagan hodisa uchun imzo qoidasi ham
    // noma'lum — uni tekshirishga urinish har doim 401 beradi va provayder
    // o'sha so'rovni soatlab qayta yuboraveradi. Bunday hodisa bilan hech
    // narsa qilmaymiz, shuning uchun tinch 200 qaytarish xavfsiz.
    const event = adapter.parseEvent(request);
    if (!event) {
      return { ok: true };
    }

    // Ish qiladigan hodisa — endi imzo majburiy.
    if (!adapter.verifySignature(request, credentials)) {
      this.logger.warn(
        `Telefoniya webhook imzosi noto‘g‘ri (korxona: ${company.id})`,
      );
      throw new UnauthorizedException('Imzo noto‘g‘ri');
    }

    await this.telephony.applyEvent(company, event);
    return { ok: true };
  }

  private webhookPath(token: string): string {
    return `/telephony/webhook/${token}`;
  }
}
