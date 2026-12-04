import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { PlatformSettings } from '../../entities/platform-settings.entity';
import { SubscriptionAccessMode } from '../enums';
import { SubscriptionSupportContacts } from '../exceptions/subscription-blocked.exception';
import {
  SubscriptionDefaults,
  SubscriptionSnapshot,
  SUBSCRIPTION_DEFAULTS,
  resolveSubscription,
} from '../subscription/subscription-access';
import {
  CUSTOMER_CHANNELS_CLOSED,
  CUSTOMER_CHANNELS_OPEN,
  CustomerChannelAccess,
  customerChannelAccess,
} from '../subscription/customer-channels';
import { PlatformTenantService } from './platform-tenant.service';

/** Platforma sozlamasi yo'q bo'lsa ishlatiladigan sinov muddati. */
const DEFAULT_TRIAL_DAYS = 14;

/**
 * Foydalanilmayotgan korxonalarni tozalash siyosati.
 *
 * Muhim: bu qiymatlar HECH QACHON avtomatik o'chirishga olib kelmaydi.
 * `autoArchiveDays` — arxivlash (qaytariladigan amal),
 * `purgeAfterDays` — faqat «tozalashga tayyor» ro'yxatiga tushirish.
 */
export interface CompanyRetentionPolicy {
  autoArchiveDays: number;
  purgeAfterDays: number;
  /** Platforma jurnali saqlash muddati (kun). 0 = cheksiz. */
  platformAuditRetentionDays: number;
}

export const DEFAULT_RETENTION: CompanyRetentionPolicy = {
  autoArchiveDays: 90,
  purgeAfterDays: 365,
  // Platforma dalili standart holatda o'chirilmaydi.
  platformAuditRetentionDays: 0,
};

/**
 * Korxona obunasining joriy holatini beradi.
 *
 * Har HTTP so'rovda ishlatiladi, shuning uchun natija qisqa muddatga
 * keshlanadi — aks holda har bir so'rov ikkita ortiqcha SELECT qiladi.
 * Obuna o'zgarganda `invalidate()` chaqiriladi, ya'ni kesh eskirib qolmaydi.
 */
@Injectable()
export class CompanyAccessService {
  private readonly ttlMs = 60_000;
  private readonly cache = new Map<
    string,
    { snapshot: SubscriptionSnapshot; expiresAt: number }
  >();
  private platformCache: {
    defaults: SubscriptionDefaults;
    contacts: SubscriptionSupportContacts;
    trialDays: number;
    retention: CompanyRetentionPolicy;
    expiresAt: number;
  } | null = null;

  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(PlatformSettings)
    private readonly platformRepo: Repository<PlatformSettings>,
    private readonly platformTenant: PlatformTenantService,
  ) {}

  /** Obuna o'zgargach (uzaytirish, to'xtatish) keshni tozalash. */
  invalidate(companyId?: string): void {
    if (companyId) {
      this.cache.delete(companyId);
      return;
    }
    this.cache.clear();
  }

  /** Platforma sozlamalari o'zgargach (grace/warn kunlari). */
  invalidatePlatform(): void {
    this.platformCache = null;
    this.cache.clear();
  }

  async getSnapshot(companyId: string): Promise<SubscriptionSnapshot> {
    const cached = this.cache.get(companyId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.snapshot;
    }

    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      // Diqqat: `resolveSubscription` kutayotgan HAR BIR ustun shu ro'yxatda
      // bo'lishi shart — tushib qolgani jimgina `undefined` bo'lib, holat
      // noto'g'ri hisoblanadi.
      select: [
        'id',
        'isActive',
        'subscriptionStatus',
        'subscriptionExpiresAt',
        'isUnlimited',
        'suspendedAt',
        'graceDays',
      ],
    });

    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }

    const { defaults } = await this.getPlatform();
    const snapshot = resolveSubscription(company, defaults);
    this.cache.set(companyId, {
      snapshot,
      expiresAt: Date.now() + this.ttlMs,
    });
    return snapshot;
  }

  async getSupportContacts(): Promise<SubscriptionSupportContacts> {
    const { contacts } = await this.getPlatform();
    return contacts;
  }

  /**
   * Ro'yxatda har bir korxona holatini hisoblash uchun — `resolveSubscription`
   * sof funksiya, shuning uchun N ta qator uchun bitta DB o'qish yetadi.
   */
  async getDefaults(): Promise<SubscriptionDefaults> {
    const { defaults } = await this.getPlatform();
    return defaults;
  }

  /** Tugashiga necha kun qolganda ogohlantirish boshlanadi. */
  async getWarnDays(): Promise<number> {
    const { defaults } = await this.getPlatform();
    return defaults.warnDays;
  }

  /** Foydalanilmayotgan korxonalarni tozalash siyosati. */
  async getRetention(): Promise<CompanyRetentionPolicy> {
    const { retention } = await this.getPlatform();
    return retention;
  }

  /** Yangi korxonaga beriladigan sinov muddati (kun). */
  async getTrialDays(): Promise<number> {
    const { trialDays } = await this.getPlatform();
    return trialDays;
  }

  /**
   * Tizimga umuman kira oladimi (o'qish ham yopiqmi).
   * Login shu tekshiruvdan foydalanadi — muddati tugagan korxona rahbari
   * kira olishi va nima bo'lganini ko'rishi kerak.
   */
  async isReadable(companyId: string): Promise<boolean> {
    const snapshot = await this.getSnapshot(companyId);
    return snapshot.mode !== SubscriptionAccessMode.BLOCKED;
  }

  /**
   * Mijoz kanallari (bot, Kabinet, Instagram, SMS, AI) uchun ruxsat —
   * qoida `customerChannelAccess` da. Platformaning o'z korxonasi obunasiz
   * (guard super adminni o'tkazgani kabi), yo'q korxona — yopiq.
   */
  async customerChannels(companyId: string): Promise<CustomerChannelAccess> {
    if (await this.platformTenant.isPlatform(companyId)) {
      return CUSTOMER_CHANNELS_OPEN;
    }
    try {
      return customerChannelAccess((await this.getSnapshot(companyId)).mode);
    } catch (err) {
      if (err instanceof NotFoundException) return CUSTOMER_CHANNELS_CLOSED;
      throw err;
    }
  }

  private async getPlatform(): Promise<{
    defaults: SubscriptionDefaults;
    contacts: SubscriptionSupportContacts;
    trialDays: number;
    retention: CompanyRetentionPolicy;
  }> {
    if (this.platformCache && this.platformCache.expiresAt > Date.now()) {
      return this.platformCache;
    }

    const row = await this.platformRepo.findOne({ where: { id: 'default' } });

    const defaults: SubscriptionDefaults = {
      graceDays: row?.subscriptionGraceDays ?? SUBSCRIPTION_DEFAULTS.graceDays,
      warnDays: row?.subscriptionWarnDays ?? SUBSCRIPTION_DEFAULTS.warnDays,
    };
    const contacts: SubscriptionSupportContacts = {
      supportPhone: row?.supportPhone ?? null,
      salesPhone: row?.salesPhone ?? null,
      contactTelegram: row?.contactTelegram ?? null,
    };

    this.platformCache = {
      defaults,
      contacts,
      trialDays: row?.subscriptionTrialDays ?? DEFAULT_TRIAL_DAYS,
      retention: {
        autoArchiveDays: row?.autoArchiveDays ?? DEFAULT_RETENTION.autoArchiveDays,
        purgeAfterDays: row?.purgeAfterDays ?? DEFAULT_RETENTION.purgeAfterDays,
        platformAuditRetentionDays:
          row?.platformAuditRetentionDays ??
          DEFAULT_RETENTION.platformAuditRetentionDays,
      },
      expiresAt: Date.now() + this.ttlMs,
    };
    return this.platformCache;
  }
}
