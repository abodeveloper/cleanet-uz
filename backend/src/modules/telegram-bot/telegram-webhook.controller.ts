import {
  Body,
  Controller,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Throttle } from '@nestjs/throttler';
import { Repository } from 'typeorm';
import { Public } from '../../common/decorators/roles.decorator';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { Company } from '../../entities/company.entity';
import { companyHasCustomerBot } from '../companies/company-telegram.util';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  companyBotKey,
  platformBotKey,
  telegramBotAls,
  type TelegramBotRuntime,
} from './telegram-bot-context';
import { TelegramBotService } from './telegram-bot.service';
import type { TgUpdate } from './telegram.types';

@ApiExcludeController()
@Controller('telegram')
export class TelegramWebhookController {
  constructor(
    private readonly bot: TelegramBotService,
    private readonly platform: PlatformSettingsService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly access: CompanyAccessService,
    private readonly features: CompanyFeaturesService,
  ) {}

  /** Cleanet platforma boti — faqat xodimlar (mijozlar korxona botida). */
  @Public()
  @Post('webhook')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  async webhook(
    @Body() body: TgUpdate,
    @Headers('x-telegram-bot-api-secret-token') headerSecret?: string,
    @Query('token') queryToken?: string,
  ) {
    const cfg = await this.platform.getTelegramConfig();
    if (!cfg.webhookSecret || !cfg.token) {
      throw new UnauthorizedException('Webhook secret sozlanmagan');
    }
    const provided = headerSecret || queryToken;
    if (!provided || provided !== cfg.webhookSecret) {
      throw new UnauthorizedException('Webhook secret noto‘g‘ri');
    }

    const runtime: TelegramBotRuntime = {
      botKey: platformBotKey(),
      companyId: null,
      token: cfg.token,
      botUsername: cfg.botUsername,
      kind: 'platform',
    };
    void telegramBotAls.run(runtime, () => this.bot.handleUpdate(body));
    return { ok: true };
  }

  /** Korxona mijoz boti. */
  @Public()
  @Post('webhook/company/:companyId')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  async companyWebhook(
    @Param('companyId') companyId: string,
    @Body() body: TgUpdate,
    @Headers('x-telegram-bot-api-secret-token') headerSecret?: string,
    @Query('token') queryToken?: string,
  ) {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company || !companyHasCustomerBot(company)) {
      throw new NotFoundException('Korxona boti sozlanmagan');
    }
    const expected = company.telegramWebhookSecret?.trim();
    if (!expected) {
      throw new UnauthorizedException('Webhook secret sozlanmagan');
    }
    const provided = headerSecret || queryToken;
    if (!provided || provided !== expected) {
      throw new UnauthorizedException('Webhook secret noto‘g‘ri');
    }
    // Arxivlangan / bekor qilingan korxona boti jim. 200 qaytariladi — aks
    // holda Telegram yangilanishni qayta-qayta yuboraveradi. Muddati
    // tugagan korxonada bot ishlaydi, faqat yangi buyurtma va AI yopiq
    // (`withCustomerChannels`, `docs/agents/platform.md`).
    // Tarifda mijoz boti yo'q — xuddi shunday jim.
    if (
      !(await this.access.customerChannels(company.id)).serve ||
      !(await this.features.has(company.id, 'customer_bot'))
    ) {
      return { ok: true };
    }

    const runtime: TelegramBotRuntime = {
      botKey: companyBotKey(company.id),
      companyId: company.id,
      token: company.telegramBotToken!.trim(),
      botUsername: company.telegramBotUsername?.trim() ?? null,
      kind: 'company',
      kabinet: await this.features.has(company.id, 'kabinet'),
    };
    void telegramBotAls.run(runtime, () => this.bot.handleUpdate(body));
    return { ok: true };
  }
}
