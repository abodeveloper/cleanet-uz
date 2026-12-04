import { CompanyFeaturesService } from '../../common/services/company-features.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac, timingSafeEqual } from 'crypto';
import { IsNull, Not, Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import { CompanyInstagramAccount } from '../../entities/company-instagram-account.entity';
import { getJwtSecret } from '../../config/jwt.config';
import {
  META_REDIRECT_PATH,
  PlatformSettingsService,
} from '../platform-settings/platform-settings.service';
import { MetaGraphClient, MetaGraphError } from './meta-graph.client';

/** «Instagram'ni ulash» havolasi shuncha daqiqa amal qiladi. */
const STATE_TTL_MINUTES = 15;

/**
 * Korxona o'z Instagram'ini platforma Meta ilovasi orqali ulaydi
 * (Unified login). Oqim: `connectUrl` → Meta oynasi → frontend
 * `/integrations/instagram/callback` → `connect(code, state)` →
 * token, biznes ID, hisoblar → har hisob webhook'ga obuna.
 *
 * `state` — imzolangan (korxona + xodim + muddat): boshqa korxona
 * sessiyasida qaytarilgan kod qabul qilinmaydi.
 */
@Injectable()
export class InstagramConnectService implements OnApplicationBootstrap {
  private readonly logger = new Logger(InstagramConnectService.name);

  constructor(
    @InjectRepository(CompanyInstagramAccount)
    private readonly accounts: Repository<CompanyInstagramAccount>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly tenant: TenantService,
    private readonly platform: PlatformSettingsService,
    private readonly graph: MetaGraphClient,
    private readonly config: ConfigService,
    private readonly features: CompanyFeaturesService,
  ) {}

  /**
   * Deploy'dan keyin ulangan hisoblar obunasi yangilanadi — obuna maydonlari
   * kengaysa (`messaging_seen`) eski hisoblar ham olsin. Faqat production
   * (lokal muhit server hisobini o'zgartirmasin). Xato ishni to'xtatmaydi.
   */
  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV !== 'production') return;
    const rows = await this.accounts.find({
      where: { disconnectedAt: IsNull() },
      select: ['id', 'igAccountId', 'accessToken'],
    });
    for (const row of rows) {
      const token = this.platform.openValue(row.accessToken);
      if (!token) continue;
      await this.graph
        .subscribe(token, row.igAccountId)
        .catch((err) =>
          this.logger.warn(`Instagram obunasi yangilanmadi: ${String(err)}`),
        );
    }
  }

  async status() {
    const companyId = this.tenant.requireCompanyId();
    const cfg = await this.platform.getMetaConfig();
    const rows = await this.accounts.find({
      where: { companyId, disconnectedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'instagramAiEnabled'],
    });
    return {
      available: Boolean(cfg.appId && cfg.appSecret && cfg.loginConfigId),
      aiEnabled: !!company?.instagramAiEnabled,
      accounts: rows.map((r) => ({
        id: r.id,
        username: r.username,
        igAccountId: r.igAccountId,
        subscribed: r.subscribed,
        lastError: r.lastError,
        connectedAt: r.createdAt.toISOString(),
      })),
    };
  }

  /** Instagram AI agenti — rahbar yoqadi (Telegram AI'dan alohida). */
  async setAiEnabled(enabled: boolean) {
    const companyId = this.tenant.requireCompanyId();
    if (enabled) await this.features.assert(companyId, 'instagram_ai');
    await this.companies.update({ id: companyId }, { instagramAiEnabled: enabled });
    return this.status();
  }

  async connectUrl(userId: string) {
    const companyId = this.tenant.requireCompanyId();
    await this.features.assert(companyId, 'instagram');
    const cfg = await this.platform.getMetaConfig();
    if (!cfg.appId || !cfg.appSecret || !cfg.loginConfigId) {
      throw new BadRequestException(
        'Instagram ulanishi hali sozlanmagan — Cleanet bilan bog‘laning',
      );
    }
    const params = new URLSearchParams({
      client_id: cfg.appId,
      config_id: cfg.loginConfigId,
      redirect_uri: this.redirectUri(),
      response_type: 'code',
      state: this.signState(companyId, userId),
    });
    return { url: `https://www.facebook.com/dialog/oauth?${params.toString()}` };
  }

  async connect(code: string, state: string, userId: string) {
    const companyId = this.tenant.requireCompanyId();
    this.verifyState(state, companyId, userId);
    const cfg = await this.platform.getMetaConfig();
    if (!cfg.appId || !cfg.appSecret) {
      throw new BadRequestException('Instagram ulanishi sozlanmagan');
    }
    let token: string;
    let businessId: string | null;
    let found: { id: string; username: string | null }[];
    try {
      token = await this.graph.exchangeCode({
        appId: cfg.appId,
        appSecret: cfg.appSecret,
        redirectUri: this.redirectUri(),
        code,
      });
      businessId = await this.graph.clientBusinessId(token).catch(() => null);
      found = await this.graph.instagramAccounts(token);
    } catch (err) {
      const message = err instanceof MetaGraphError ? err.message : String(err);
      this.logger.warn(`Instagram ulanmadi: ${message}`);
      throw new BadRequestException(`Meta: ${message}`);
    }
    if (!found.length) {
      throw new BadRequestException(
        'Instagram hisobi tanlanmadi — qayta urinib, hisobingizni belgilang',
      );
    }
    const taken = await this.accounts.find({
      where: {
        igAccountId: Not(IsNull()),
        disconnectedAt: IsNull(),
        companyId: Not(companyId),
      },
      select: ['igAccountId'],
    });
    const takenIds = new Set(taken.map((t) => t.igAccountId));
    const connected: string[] = [];
    const skipped: string[] = [];
    for (const acc of found) {
      if (takenIds.has(acc.id)) {
        skipped.push(acc.username ?? acc.id);
        continue;
      }
      let row = await this.accounts.findOne({
        where: { companyId, igAccountId: acc.id, disconnectedAt: IsNull() },
      });
      row = this.accounts.create({
        ...(row ?? {}),
        companyId,
        igAccountId: acc.id,
        username: acc.username,
        clientBusinessId: businessId,
        accessToken: this.platform.sealValue(token),
        connectedById: userId,
        disconnectedAt: null,
        subscribed: false,
        lastError: null,
      });
      row = await this.accounts.save(row);
      try {
        await this.graph.subscribe(token, acc.id);
        await this.accounts.update({ id: row.id }, { subscribed: true });
      } catch (err) {
        const message =
          err instanceof MetaGraphError ? err.message : String(err);
        await this.accounts.update({ id: row.id }, { lastError: message });
      }
      connected.push(acc.username ?? acc.id);
    }
    if (!connected.length) {
      throw new ConflictException(
        'Bu Instagram hisobi boshqa korxonaga ulangan',
      );
    }
    return { connected, skipped, ...(await this.status()) };
  }

  async disconnect(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const row = await this.accounts.findOne({
      where: { id, companyId, disconnectedAt: IsNull() },
      select: ['id', 'igAccountId', 'accessToken'],
    });
    if (!row) throw new NotFoundException('Hisob topilmadi');
    const token = this.platform.openValue(row.accessToken);
    if (token) {
      await this.graph.unsubscribe(token, row.igAccountId).catch(() => null);
    }
    await this.accounts.update(
      { id: row.id },
      { disconnectedAt: new Date(), accessToken: null, subscribed: false },
    );
    return this.status();
  }

  private redirectUri(): string {
    const frontend = (this.config.get<string>('FRONTEND_URL') ?? '')
      .trim()
      .replace(/\/+$/, '');
    if (!frontend) {
      throw new BadRequestException('FRONTEND_URL sozlanmagan');
    }
    return `${frontend}${META_REDIRECT_PATH}`;
  }

  private signState(companyId: string, userId: string): string {
    const exp = Date.now() + STATE_TTL_MINUTES * 60_000;
    const payload = Buffer.from(
      JSON.stringify({ c: companyId, u: userId, e: exp }),
    ).toString('base64url');
    return `${payload}.${this.mac(payload)}`;
  }

  private verifyState(state: string, companyId: string, userId: string) {
    const [payload, mac] = (state ?? '').split('.');
    const expected = payload ? this.mac(payload) : '';
    const ok =
      !!mac &&
      mac.length === expected.length &&
      timingSafeEqual(Buffer.from(mac), Buffer.from(expected));
    let data: { c?: string; u?: string; e?: number } = {};
    if (ok) {
      try {
        data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      } catch {
        data = {};
      }
    }
    if (
      !ok ||
      data.c !== companyId ||
      data.u !== userId ||
      !data.e ||
      data.e < Date.now()
    ) {
      throw new BadRequestException(
        'Ulash havolasi eskirgan yoki boshqa hisobniki — qaytadan «Instagram’ni ulash» ni bosing',
      );
    }
  }

  private mac(payload: string): string {
    return createHmac('sha256', `${getJwtSecret(this.config)}:instagram-state`)
      .update(payload)
      .digest('base64url');
  }
}
