import { browserAudioMime } from '../customer-bot-ai/customer-voice-rules';
import { KabinetAiChatService } from '../telegram-bot/kabinet-ai-chat.service';
import { kabinetChatId } from '../customer-bot-ai/customer-bot-ai-rules';
import { normalizeBonusProgram } from '../../common/settings/bonus-program';
import type { CustomerCancelReason } from '../../entities/customer-order-request.entity';
import {
  markKabinetContactIntent,
  markKabinetPhoneChangeIntent,
} from '../telegram-bot/kabinet-contact-intent';
import { CustomerProfileService } from '../telegram-bot/customer-profile.service';
import { prettyPhone, socialDisplay, socialUrl } from '../../common/settings/contact-links';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { withCustomerChannels } from '../../common/subscription/customer-channels';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PROMO_CODE_PATTERN } from '../promotions/dto/promotions.dto';
import { normalizePromoCode } from '../promotions/promotion-rules';
import { PromotionsService, type PromoOffer } from '../promotions/promotions.service';
import {
  REFERRAL_START_PREFIX,
  activeReferralProgram,
  referralCodeFor,
  referrerSummary,
  pendingFriendInvite,
} from '../promotions/referral-rule';
import type { Promotion } from '../../entities/promotion.entity';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { CustomerAppSessionsService } from './customer-app-sessions.service';
import { SESSION_TTL_DAYS } from './web-login-rules';
import {
  hasPrivacyConsent,
  PRIVACY_POLICY_DATE,
  PRIVACY_POLICY_VERSION,
  type PrivacyConsentChannel,
} from './privacy-consent';
import { privacyPolicyText } from './privacy-policy-text';
import { getJwtSecret } from '../../config/jwt.config';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderType,
  isTerminalItemStatus,
  ServiceUnitType,
} from '../../common/enums';
import {
  type RatingReason,
  clockText,
  sanitizeCustomerBotSettings,
} from '../../common/settings/customer-bot';
import {
  closedReasonText,
  operatorCallText,
  pickupLimitText,
} from '../../common/settings/customer-schedule';
import { OrderVisit } from '../../entities/order-visit.entity';
import { visitArrivedAt } from '../driver-tracking/order-visit-rules';
import { catalogUnitPrice, expressUnitPrice } from '../../common/utils/order-pricing.util';
import { isSeparateAddons } from '../../common/utils/addon-pricing.util';
import { isPiecePriced, localizedAddonName, optionalAddons, shownAddons } from '../../common/utils/service-addons.util';
import { customerLeadDays } from '../../common/utils/promise-deadline.util';
import { withoutDots } from '../../common/utils/without-dots.util';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { Service } from '../../entities/service.entity';
import { PaymentStatus, PaymentType } from '../../common/enums';
import { pinQuality } from '../../common/utils/pin-source.util';
import { TelegramChatPref } from '../../entities/telegram-chat-pref.entity';
import {
  companyBotDeepLink,
  companyHasCustomerBot,
} from '../companies/company-telegram.util';
import { CompanyClickService } from '../click/company-click.service';
import { CustomerBotRequestService } from '../telegram-bot/customer-bot-request.service';
import { CustomerRatingService } from '../telegram-bot/customer-rating.service';
import { companyRatingSummary } from '../telegram-bot/company-rating-summary';
import { CUSTOMER_COPY, hoursText } from '../telegram-bot/telegram-customer-copy';
import {
  PAYABLE_STATUSES,
  TelegramCustomerFlowService,
} from '../telegram-bot/telegram-customer-flow.service';
import {
  companyContactOf,
  offersOnSite,
  offersWorkshop,
} from '../telegram-bot/telegram-customer-format';
import {
  type BotLocale,
  L,
  isBotLocale,
  localeFromTelegram,
  withBotLocale,
  type AppLocale,
  baseLocaleOf,
  isAppLocale,
  withAppLocale,
} from '../telegram-bot/telegram-locale';
import { cyrillicDeep, newLatinDeep } from '../../common/utils/uz-cyrillic.util';
import {
  customerItemsEmptyText,
  customerOrderStatus,
  customerItemView,
  customerWorkLines,
  customerScheduleFact,
  formatBusinessDate,
  formatBusinessDay,
  formatUnitRate,
  customerDiscountLines,
  customerTotals,
} from '../telegram-bot/telegram-order-format';
import {
  withPendingWaiver,
  withPendingWaivers,
} from '../telegram-bot/customer-balance';
import { PortfolioService } from '../portfolio/portfolio.service';
import { CustomerEtaService } from '../notifications/customer-eta.service';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { CustomerFeedService } from '../notifications/customer-feed.service';
import { formatCustomerEtaValue } from '../notifications/customer-eta';
import {
  customerItemKind,
  closedOrderStatus,
  hoursView,
  requestWhenText,
  overdueDays,
  courierStatusHint,
  courierStatusTitle,
  customerCourier,
  customerStages,
  customerStageScene,
} from './customer-app-view';
import { verifyTelegramInitData } from './telegram-init-data';
import { CustomerFamilyService } from '../customer-family/customer-family.service';
import { localizedService, serviceGroupKey, serviceItemKind, serviceItemName } from '../../common/settings/service-catalog';
import { defaultAboutText } from './about-default';
import { customerPayMethods } from './pay-methods';

/** Mijoz tokeni — xodim tokenidan ALOHIDA sir va auditoriya bilan. */
const AUDIENCE = 'customer-app';
/** Mehmon (raqamini ulashmagan) — faqat ochiq ma'lumot: narxlar, korxona, xarita. */
const GUEST_AUDIENCE = 'customer-app-guest';
const TOKEN_TTL = '12h';
const ORDERS_LIMIT = 30;
/** «Biz haqimizda»: bundan kam yakunlangan buyurtma soni ko'rsatilmaydi. */
const ABOUT_ORDERS_MIN = 50;
/** «1 287» → «1 200»: ekranda «+» bilan — pastga yaxlitlangan son rost. */
export function roundDownOrders(n: number): number {
  const step = n >= 10_000 ? 1000 : n >= 1000 ? 100 : 10;
  return Math.floor(n / step) * step;
}
/** Baho so'raladigan yopilgan buyurtma — undan eskisini mijoz eslamaydi. */
const RATE_WINDOW_MS = 30 * 86_400_000;

/** Kelayotgan xodim (ismi, raqami) — `customerCourier` shulardan. */
const ORDER_RELATIONS = ['items', 'items.service', 'driver', 'deliveryDriver', 'onSiteWasher'];

const CLOSED: string[] = [
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.CANCELLED,
];

export type CustomerAppContext = {
  /** Ko'rilayotgan karta — o'ziniki yoki oila a'zosiniki. */
  customerId: string;
  companyId: string;
  /**
   * Telegram foydalanuvchi id (shaxsiy chatda chat id ham shu). Brauzerda
   * (SMS kod bilan kirilgan) — `null`: soxta chat id hech qayerga yozilmaydi,
   * aks holda bot unga xabar yuborib qo'yardi.
   */
  chatId: string | null;
  /** Brauzer sessiyasi (`customer_app_sessions`); Telegram'da `null`. */
  sessionId: string | null;
  /** Shu Telegram'ning O'Z kartasi. */
  selfId: string;
  /** Oila a'zosining kartasi ko'rilyapti — profil va manzilni o'zgartirib bo'lmaydi. */
  family: boolean;
};

/** `sub` — ko'rilayotgan karta, `self` — o'z kartasi (eski tokenda yo'q = `sub`). */
type TokenPayload = { sub: string; cid: string; chat?: string; self?: string; sid?: string };
/** Brauzerdagi mehmonda `chat` yo'q. */
type GuestPayload = { cid: string; chat?: string; guest: true };
/** Token kimga bog'langan — Telegram chati yoki brauzer sessiyasi. */
type TokenBase = { cid: string; chat: string | null; sid: string | null };

/** Kim so'rayapti — ulangan mijozmi yoki mehmon (raqamsiz). */
export type CustomerAppViewer =
  | { kind: 'customer'; ctx: CustomerAppContext }
  | { kind: 'guest'; companyId: string; chatId: string | null };

export type CustomerAppRequestInput = {
  fulfillmentMode: OrderFulfillmentMode | null;
  /** Eski Kabinetda yo'q. */
  orderType?: OrderType | null;
  serviceIds: string[];
  location: { lat: number; lng: number } | null;
  addressText: string | null;
  when: 'today' | 'tomorrow' | 'agree';
  comment: string | null;
  /** Har xizmat bo'yicha miqdor (eski Kabinetda yo'q). */
  items?: { serviceId: string; count?: number; sizes?: { w: number; l: number }[]; addonIds?: string[] }[];
  /** Mijoz kiritgan promokod (ixtiyoriy) — yuborishda tekshiriladi. */
  promoCode?: string | null;
};

/** Kabinetga aksiya ko'rinishi — matnni ekran o'z tilida yozadi. */
export type CustomerAppPromoView = {
  code: string | null;
  rewardType: string;
  rewardValue: string;
  maxDiscount: string | null;
  /** Eng kam buyurtma summasi — Kabinet chegirmani shundan kichik narxda ko'rsatmaydi. */
  minOrderAmount: string | null;
};

function promoView(p: PromoOffer): CustomerAppPromoView {
  return {
    code: p.code,
    rewardType: p.rewardType,
    rewardValue: p.rewardValue,
    maxDiscount: p.maxDiscount,
    minOrderAmount: p.minOrderAmount,
  };
}

/**
 * Telegram Mini App — «Kabinet».
 *
 * Kim ekani `initData` imzosidan (korxona botining tokeni bilan), keyin
 * qisqa muddatli MIJOZ tokeni. Bu token xodim API'siga kira olmaydi: sir
 * ham, auditoriya ham boshqa, xodim strategiyasi uni umuman tanimaydi.
 *
 * Yozadigan amallar (so'rov, to'lov, baho) bot QOIDALARINI qayta
 * ishlatadi — `CustomerBotRequestService.submit`,
 * `TelegramCustomerFlowService.resolvePayLink`, `CustomerRatingService`.
 * Ilova ikkinchi qoida yozmaydi: aks holda bot va ilova bitta so'rovni,
 * bitta to'lovni ikki xil hal qilardi.
 *
 * Matnlar (holat nomi, o'lcham, narx, sana) bot bilan BITTA manbadan —
 * `telegram-order-format.ts`.
 */
@Injectable()
export class CustomerAppService {
  private readonly secret: string;

  constructor(
    config: ConfigService,
    private readonly jwt: JwtService,
    private readonly companyClick: CompanyClickService,
    private readonly flow: TelegramCustomerFlowService,
    private readonly requests: CustomerBotRequestService,
    private readonly rating: CustomerRatingService,
    private readonly profile: CustomerProfileService,
    private readonly portfolio: PortfolioService,
    private readonly eta: CustomerEtaService,
    private readonly feed: CustomerFeedService,
    private readonly family: CustomerFamilyService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(TelegramChatPref)
    private readonly prefRepo: Repository<TelegramChatPref>,
    private readonly webSessions: CustomerAppSessionsService,
    private readonly smsGate: CustomerSmsService,
    private readonly promotions: PromotionsService,
    private readonly access: CompanyAccessService,
    private readonly features: CompanyFeaturesService,
    private readonly aiChat: KabinetAiChatService,
  ) {
    this.secret = `${getJwtSecret(config)}:${AUDIENCE}`;
    this.guestSecret = `${getJwtSecret(config)}:${GUEST_AUDIENCE}`;
  }

  private readonly guestSecret: string;

  // ─── Kirish ──────────────────────────────────────────────────────────

  /**
   * `initData` → mijoz tokeni. Raqami botga ulanmagan odamga token
   * berilmaydi (`linked: false`). Kabinet raqam so'rayotgan bo'lsa
   * (`expectContact`) belgi qo'yiladi: kontakt botga kelganda bot hisobni
   * shu Kabinet uchun ulaydi (`kabinet-contact-intent.ts`), Kabinet esa
   * shu chaqiruvni qayta-qayta so'rab ulanishni kutadi.
   */
  async session(
    companyId: string,
    initData: string,
    opts: { expectContact?: boolean } = {},
  ) {
    const company = await this.companyRepo.findOne({
      where: { id: companyId, isActive: true },
    });
    if (!company || !companyHasCustomerBot(company)) {
      throw new NotFoundException('Korxona topilmadi');
    }
    await this.assertServing(companyId);
    const user = verifyTelegramInitData(
      initData,
      company.telegramBotToken!.trim(),
    );
    if (!user) throw new UnauthorizedException('Telegram tasdig‘i yaroqsiz');

    const pref = await this.prefRepo.findOne({ where: { chatId: user.id } });
    // Kabinet tili bot tilidan kengroq (kirill, inglizcha); bo'lmasa bot tili.
    const locale: AppLocale = isAppLocale(pref?.appLocale)
      ? pref.appLocale
      : isBotLocale(pref?.locale)
        ? pref.locale
        : localeFromTelegram(user.languageCode);

    const customer = await this.customerRepo.findOne({
      where: { companyId, telegramChatId: user.id },
      select: ['id'],
    });
    // Korxona rangi BIRINCHI javobda — Kabinet standart ko'k bilan ochilib,
    // keyin rangini almashtirmasin.
    const brandColor = sanitizeCustomerBotSettings(company.customerBotSettings).cabinet.color ?? null;
    const base = { locale, companyName: company.name, brandColor };
    if (!customer) {
      if (opts.expectContact) markKabinetContactIntent(companyId, user.id);
      // Mehmon tokeni — Kabinet raqamsiz ham ochiladi (narxlar, ishlar,
      // aloqa); shaxsiy bo'limlar «Kirish» ni so'raydi. Mijoz tokenidan
      // boshqa sir va auditoriya — u bilan hech kimning ma'lumoti ochilmaydi.
      const guestToken = await this.signGuest(companyId, user.id);
      return { ...base, linked: false as const, guestToken };
    }

    const token = await this.sign({ cid: companyId, chat: user.id, sid: null }, customer.id, customer.id);
    return { ...base, linked: true as const, token };
  }

  /**
   * Brauzerda ochilgan Kabinet (Telegramsiz): mehmon tokeni — narxlar,
   * ishlar, aloqa ochiq. «Kirish» (SMS kod) faqat korxona «Mijozlarga SMS»
   * ni yoqqan bo'lsa (`webLogin`) — bitta o'chirgich, bitta pul qarori.
   */
  async webBoot(companyId: string) {
    const company = await this.companyRepo.findOne({
      where: { id: companyId, isActive: true },
      select: ['id', 'name', 'telegramBotUsername', 'telegramBotToken', 'customerBotSettings'],
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    await this.assertServing(companyId);
    const guestToken = await this.signGuest(companyId, null);
    const botUsername = company.telegramBotUsername?.trim().replace(/^@/, '') || null;
    return {
      companyName: company.name,
      brandColor: sanitizeCustomerBotSettings(company.customerBotSettings).cabinet.color ?? null,
      linked: false as const,
      guestToken,
      // SMS qoidasi bilan BIR joydan (platforma, ruxsat, korxona, «Kirish
      // kodlari» guruhi) — `CustomerSmsService.webLoginAvailable`.
      webLogin: await this.smsGate.webLoginAvailable(companyId),
      botUsername,
      // Telegram orqali kirish — faqat korxona boti kerak (SMS'dan mustaqil).
      telegramLogin: !!botUsername && companyHasCustomerBot(company),
    };
  }

  private sign(base: TokenBase, viewId: string, selfId: string) {
    const payload: TokenPayload = { sub: viewId, cid: base.cid, self: selfId };
    if (base.chat) payload.chat = base.chat;
    if (base.sid) payload.sid = base.sid;
    // Brauzer sessiyasi serverda yopiladi — token uzoq yashaydi (har kirish
    // pullik SMS); Telegram tokeni `initData` bilan bepul yangilanadi.
    const expiresIn = base.sid ? `${SESSION_TTL_DAYS}d` : TOKEN_TTL;
    return this.jwt.signAsync(payload, { secret: this.secret, audience: AUDIENCE, expiresIn });
  }

  /** Mehmon tokeni — mijoz tokenidan boshqa sir va auditoriya. Brauzerda chat yo'q. */
  private signGuest(companyId: string, chatId: string | null) {
    const payload: GuestPayload = { cid: companyId, guest: true };
    if (chatId) payload.chat = chatId;
    return this.jwt.signAsync(payload, { secret: this.guestSecret, audience: GUEST_AUDIENCE, expiresIn: TOKEN_TTL });
  }

  /** SMS kod bilan kirgan brauzer sessiyasining tokeni. */
  signWeb(companyId: string, sessionId: string, viewId: string, selfId: string) {
    return this.sign({ cid: companyId, chat: null, sid: sessionId }, viewId, selfId);
  }

  private baseOf(ctx: CustomerAppContext): TokenBase {
    return { cid: ctx.companyId, chat: ctx.chatId, sid: ctx.sessionId };
  }

  /**
   * Kartalar orasida almashish — o'z kartasi yoki kuzatayotgan oila
   * a'zosining kartasi. Yangi token o'sha kartani ochadi; chiqib-kirish yo'q.
   */
  async switchCard(ctx: CustomerAppContext, customerId: string) {
    if (!(await this.family.canFollow(ctx.companyId, ctx.selfId, customerId))) {
      throw new NotFoundException('Karta topilmadi');
    }
    return { token: await this.sign(this.baseOf(ctx), customerId, ctx.selfId) };
  }

  async setFamilyMuted(ctx: CustomerAppContext, customerId: string, muted: boolean) {
    return this.family.setMuted(ctx.companyId, ctx.selfId, customerId, muted);
  }

  /** Kuzatishni to'xtatish — so'ng o'z kartasining tokeni. */
  async leaveFamily(ctx: CustomerAppContext, customerId: string) {
    await this.family.leave(ctx.companyId, ctx.selfId, customerId);
    return { token: await this.sign(this.baseOf(ctx), ctx.selfId, ctx.selfId) };
  }

  /** Karta egasi kuzatuvchini olib tashlaydi (faqat o'z kartasida). */
  async removeFollower(ctx: CustomerAppContext, linkId: string) {
    this.assertOwnCard(ctx);
    return this.family.removeByOwner(ctx.companyId, ctx.customerId, linkId);
  }

  /** Oila a'zosining kartasida egasining ma'lumoti o'zgartirilmaydi. */
  assertOwnCard(ctx: CustomerAppContext) {
    if (ctx.family) {
      throw new ForbiddenException({
        message: 'Bu oila a‘zongizning ma’lumoti — uni faqat uning o‘zi o‘zgartiradi',
        code: 'FAMILY_READ_ONLY',
      });
    }
  }

  /**
   * Kabinetdagi «buyurtma berish» / AI — rahbar sozlamasi VA obuna
   * (`withCustomerChannels`): muddati tugagan korxonada yangi buyurtma yo'q.
   */
  private async botSettings(companyId: string, raw: unknown) {
    return this.features.withPlan(
      companyId,
      withCustomerChannels(
        sanitizeCustomerBotSettings(raw),
        await this.access.customerChannels(companyId),
      ),
    );
  }

  /** Arxivlangan / bekor qilingan yoki tarifida Kabinet yo'q korxona. */
  private async assertServing(companyId: string): Promise<void> {
    if (!(await this.serving(companyId))) {
      throw new NotFoundException('Korxona topilmadi');
    }
  }

  private async serving(companyId: string): Promise<boolean> {
    return (
      (await this.access.customerChannels(companyId)).serve &&
      (await this.features.has(companyId, 'kabinet'))
    );
  }

  /**
   * `consentFree` — shaxsiy ma'lumot roziligisiz ham ochiq (`me`, rozilik,
   * chiqish, til). Qolgan HAR shaxsiy endpoint rozilik so'raydi
   * (`privacy-consent.ts`).
   */
  async resolve(
    authorization?: string,
    opts: { consentFree?: boolean } = {},
  ): Promise<CustomerAppContext> {
    const token = authorization?.replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new UnauthorizedException();
    let p: TokenPayload;
    try {
      p = await this.jwt.verifyAsync<TokenPayload>(token, {
        secret: this.secret,
        audience: AUDIENCE,
      });
    } catch {
      throw new UnauthorizedException();
    }
    // Arxivlangan / bekor qilingan korxona — ochiq token ham o'ladi (qayta
    // kirish `session` da «Korxona topilmadi» ga uriladi).
    if (!(await this.serving(p.cid))) {
      throw new UnauthorizedException();
    }
    const selfId = p.self ?? p.sub;
    if (p.sid) {
      // Brauzer: sessiya ochiq VA kartaning asosiy raqami hamon kod
      // yuborilgan raqam. «Chiqish» yoki raqam o'zgarsa token darhol o'ladi.
      await this.webSessions.assertOpen(p.cid, p.sid, selfId);
    } else {
      // Mijoz botdan uzilgan bo'lsa (raqam boshqa chatga ulangan) — eski
      // token bilan uning ma'lumoti ochilmasin.
      if (!p.chat) throw new UnauthorizedException();
      const still = await this.customerRepo.count({
        where: { id: selfId, companyId: p.cid, telegramChatId: p.chat },
      });
      if (!still) throw new UnauthorizedException();
    }
    // Oila a'zosining kartasi — bog'lanish hali faol bo'lsa (egasi yoki xodim
    // olib tashlasa token darhol o'ladi).
    if (p.sub !== selfId && !(await this.family.canFollow(p.cid, selfId, p.sub))) {
      throw new UnauthorizedException();
    }
    if (!opts.consentFree) {
      const self = await this.customerRepo.findOne({
        where: { id: selfId, companyId: p.cid },
        select: ['id', 'pdConsentVersion'],
      });
      if (!hasPrivacyConsent(self?.pdConsentVersion)) {
        throw new ForbiddenException({
          message: 'Avval shaxsiy ma’lumotlarga rozilik bering',
          code: 'CONSENT_REQUIRED',
        });
      }
    }
    return {
      customerId: p.sub,
      companyId: p.cid,
      chatId: p.sid ? null : (p.chat ?? null),
      sessionId: p.sid ?? null,
      selfId,
      family: p.sub !== selfId,
    };
  }

  /**
   * Kabinet AI suhbati — faqat BRAUZERDA (`sessionId`): Telegram ichida
   * «Savol berish» bot suhbatiga qaytaradi (bitta suhbat joyi). O'z kartasi
   * (`selfId`) bilan — oila a'zosining kartasini ko'rayotgan odam ham o'zi
   * yozadi, javob esa unga.
   */
  async aiChatStatus(ctx: CustomerAppContext) {
    if (!ctx.sessionId) return { enabled: false, messages: [] };
    return this.aiChat.status(ctx.companyId, ctx.selfId);
  }

  async aiChatVoice(
    ctx: CustomerAppContext,
    file: { buffer: Buffer; mimetype: string } | undefined,
    lang: AppLocale,
  ) {
    if (!ctx.sessionId) {
      throw new ForbiddenException('Savolni botga yozing');
    }
    const mimeType = browserAudioMime(file?.mimetype);
    if (!file?.buffer?.length || !mimeType) {
      throw new BadRequestException('Ovoz yozuvi yuborilmadi');
    }
    return this.aiChat.voice({
      companyId: ctx.companyId,
      customerId: ctx.selfId,
      audio: file.buffer,
      mimeType,
      locale: lang === 'ru' ? 'ru' : 'uz',
    });
  }

  async aiChatAsk(ctx: CustomerAppContext, text: string, lang: AppLocale) {
    if (!ctx.sessionId) {
      throw new ForbiddenException('Savolni botga yozing');
    }
    const customer = await this.customerRepo.findOne({
      where: { id: ctx.selfId, companyId: ctx.companyId },
    });
    if (!customer) throw new UnauthorizedException();
    return this.aiChat.ask({
      companyId: ctx.companyId,
      customer,
      text,
      locale: lang === 'ru' ? 'ru' : 'uz',
    });
  }

  /**
   * Ochiq endpointlar uchun: mijoz tokeni bo'lsa — mijoz, aks holda mehmon
   * tokeni. Shaxsiy endpointlar `resolve` ni chaqiradi — mehmon u yerdan o'tmaydi.
   */
  async resolveViewer(authorization?: string): Promise<CustomerAppViewer> {
    const token = authorization?.replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new UnauthorizedException();
    let guest: GuestPayload | null = null;
    try {
      const g = await this.jwt.verifyAsync<GuestPayload>(token, {
        secret: this.guestSecret,
        audience: GUEST_AUDIENCE,
      });
      if (g.guest === true) guest = g;
    } catch {
      // Mehmon tokeni emas — mijoz tokeni sifatida tekshiriladi.
    }
    if (guest) {
      // Arxivlangan / bekor qilingan korxona — mehmon ham kirmaydi.
      if (!(await this.serving(guest.cid))) {
        throw new UnauthorizedException();
      }
      return { kind: 'guest', companyId: guest.cid, chatId: guest.chat ?? null };
    }
    // Ochiq endpointlar — rozilik so'ralmaydi (mehmonga ham ochiq).
    return { kind: 'customer', ctx: await this.resolve(authorization, { consentFree: true }) };
  }

  /** Ochiq endpoint uchun korxona va chat — mijozda ham, mehmonda ham. */
  static scopeOf(v: CustomerAppViewer): { companyId: string; chatId: string | null } {
    return v.kind === 'guest' ? v : { companyId: v.ctx.companyId, chatId: v.ctx.chatId };
  }

  // ─── O'qish ──────────────────────────────────────────────────────────

  /**
   * Mehmon bosh ekrani — mijoz bosh ekrani SHAKLIDA, lekin shaxsiy ma'lumotsiz
   * (buyurtma, qarz, manzil yo'q). Korxona, brend, baho va «buyurtma berish
   * mumkinmi» — mijoznikidek.
   */
  async guestOverview(companyId: string, chatId: string | null, app: AppLocale) {
    const locale = baseLocaleOf(app);
    const [company, canPayOnline, blocked, aiChat] = await Promise.all([
      this.companyRepo.findOne({
        where: { id: companyId },
        select: ['id', 'name', 'logoUrl', 'phone', 'customerPhone', 'customerBotSettings', 'telegramBotUsername'],
      }),
      this.companyClick.isCheckoutReady(companyId),
      chatId ? this.requests.isChatBlocked(companyId, chatId) : false,
      this.aiChat.isOn(companyId),
    ]);
    if (!company) throw new UnauthorizedException();
    const settings = await this.botSettings(companyId, company.customerBotSettings);
    const ratings = await this.ratingSummary(companyId);
    const smsOn = !(await this.smsGate.promoOff(companyId));
    return this.inLocale(app, () => ({
      guest: true as const,
      // «Yordam kerakmi?» mehmonga ham chiqadi, suhbat esa KIRGACH ochiladi:
      // `ai/chat` mehmonga yopiq (raqamsiz murojaatga qo'ng'iroq qilib
      // bo'lmaydi, begona AI limitini sarflaydi). Bu — faqat yoqilganlik.
      aiChat,
      ...this.companyHead(company, settings, locale),
      customer: { fullName: '', phone: null, phone2: null, nameUnknown: true, since: null, isNew: true },
      addresses: [],
      // Kirish ekranidagi aksiya belgisi — faqat aksiya SMS'i ochiq bo'lsa (`promoOff`).
      privacy: {
        consented: false,
        at: null,
        askPromo: smsOn,
      },
      ratings,
      account: { debt: 0, debtDue: null, debtOverdueDays: null, openDue: 0, canPayOnline },
      active: [],
      request: null,
      ordering: settings.ordering && !blocked,
      unreadMessages: 0,
      orders: [],
    }));
  }

  /** Korxona va Kabinet ko'rinishi — mijoz va mehmon bosh ekrani bir xil. */
  private companyHead(
    company: Company,
    settings: ReturnType<typeof sanitizeCustomerBotSettings>,
    locale: string,
  ) {
    const cabinet = settings.cabinet;
    const pick = (v: { uz: string | null; ru: string | null }) =>
      (locale === 'ru' ? v.ru : v.uz) ?? null;
    return {
      company: {
        name: company.name,
        logoUrl: company.logoUrl,
        phone: company.customerPhone?.trim() || company.phone?.trim() || null,
        // «Savol berish» — botdagi suhbatga qaytadi (AI/operator o'sha yerda).
        botLink: companyBotDeepLink(company.telegramBotUsername),
      },
      // Kabinet ko'rinishi — rahbar «Mijoz boti → Kabinet» da sozlaydi.
      brand: {
        logo: cabinet.logo,
        color: cabinet.color,
        // Standart jumla hech narsa va'da qilmaydi (muddat, narx, usul).
        slogan:
          pick(cabinet.slogan) ??
          L('Gilamingiz yana yangidek yashnaydi', 'Ваш ковёр снова засияет как новый', 'Your carpet will shine like new again'),
        tagline: pick(cabinet.tagline),
      },
    };
  }

  /** Bosh ekran: hisob, faol buyurtmalar, ochiq so'rov va ro'yxat. */
  async overview(ctx: CustomerAppContext, app: AppLocale) {
    const locale = baseLocaleOf(app);
    const [company, customer, rawOrders, canPayOnline, pending, blocked] =
      await Promise.all([
        this.companyRepo.findOne({
          where: { id: ctx.companyId },
          select: ['id', 'name', 'logoUrl', 'phone', 'customerPhone', 'customerBotSettings', 'telegramBotUsername'],
        }),
        this.customerRepo.findOne({
          where: { id: ctx.customerId, companyId: ctx.companyId },
          select: [
            'id',
            'fullName',
            'phoneNumber',
            'phoneNumber2',
            'nameUnknown',
            'debtBalance',
            'debtDueAt',
            'address',
            'addressDetails',
            'locationLat',
            'locationLng',
            'locationSource',
            'createdAt',
            // Aksiya SMS'iga rozilik (`promoSms`) — select'da bo'lmasa doim «yo'q» chiqardi.
            'smsOptOut',
            'promoSmsConsentAt',
            'pdConsentAt',
            'pdConsentVersion',
          ],
        }),
        this.orderRepo.find({
          where: { companyId: ctx.companyId, customerId: ctx.customerId },
          relations: ORDER_RELATIONS,
          order: { orderNumber: 'DESC' },
          take: ORDERS_LIMIT,
        }),
        this.companyClick.isCheckoutReady(ctx.companyId),
        this.requests.pendingRequest(ctx.companyId, ctx.customerId),
        ctx.chatId
          ? this.requests.isChatBlocked(ctx.companyId, ctx.chatId)
          : this.requests.isCustomerBlocked(ctx.companyId, ctx.customerId),
      ]);
    if (!customer || !company) throw new UnauthorizedException();
    // Jadval faqat ochiq so'rov bo'lsa kerak — «operator qachon qo'ng'iroq qiladi».
    const pendingSchedule = pending ? await this.flow.scheduleFor(ctx.companyId) : null;
    const unreadMessages = await this.feed.unreadCount(ctx.companyId, ctx.customerId);
    const settings = await this.botSettings(ctx.companyId, company.customerBotSettings);
    // Qoldiq server bilan BIR XIL — kutilayotgan kechish ham ayiriladi.
    const orders = await withPendingWaivers(this.orderRepo.manager, rawOrders);
    const ratings = await this.ratingSummary(ctx.companyId);
    const [cards, followers] = await Promise.all([
      this.family.cardsFor(ctx.companyId, ctx.selfId),
      ctx.family ? Promise.resolve([]) : this.family.followersOf(ctx.companyId, ctx.customerId),
    ]);
    const arrived = await this.arrivedLegs(
      ctx.companyId,
      orders.filter((o) => !CLOSED.includes(o.status)).map((o) => o.id),
    );
    for (const o of orders) o.customer = customer as Customer;
    const advances = await this.advanceRequests(
      ctx.companyId,
      orders.filter((o) => !CLOSED.includes(o.status)).map((o) => o.id),
    );
    const etas = await this.etasFor(
      orders.filter((o) => !CLOSED.includes(o.status)).slice(0, 5),
      arrived,
      app === 'en' ? 'en' : locale,
    );

    // Raqamni SMS kod bilan almashtirish — SMS qoidasi bilan BIR joydan
    // (Telegram'da ham, brauzerda ham).
    const phoneChangeSms = await this.smsGate.webLoginAvailable(ctx.companyId);
    // Aksiya SMS'iga rozilik — faqat aksiya SMS'i ochiq bo'lsa so'raladi
    // (`promoOff`; buyurtma SMS'lari o'chiq bo'lsa ham aksiya ishlaydi).
    const smsOn = !(await this.smsGate.promoOff(ctx.companyId));
    // Rozilik ODAMNIKI — oila a'zosining kartasi ko'rilsa ham o'z kartasidan.
    const consentOf = ctx.family
      ? await this.customerRepo.findOne({
          where: { id: ctx.selfId, companyId: ctx.companyId },
          select: ['id', 'pdConsentAt', 'pdConsentVersion', 'smsOptOut', 'promoSmsConsentAt'],
        })
      : customer;

    return this.inLocale(app, () => {
      const list = orders.map((o) => this.summary(o, settings.rating, arrived, etas, customer.debtDueAt ?? null, advances));
      const debt = Math.max(0, Number(customer.debtBalance) || 0);
      return {
        ...this.companyHead(company as Company, settings, locale),
        customer: {
          fullName: customer.fullName,
          phone: customer.phoneNumber,
          // Qo'shimcha raqam — mijoz «Profil → Tahrirlash» da o'zi qo'shadi.
          phone2: customer.phoneNumber2 ?? null,
          phoneChangeSms,
          promoSms: smsOn
            ? {
                consent: Boolean(customer.promoSmsConsentAt),
                optedOut: customer.smsOptOut === true,
              }
            : null,
          nameUnknown: customer.nameUnknown === true,
          since: customer.createdAt,
          // Yangi mijoz — bekor qilinmagan buyurtmasi yo'q (botdagi
          // `isFreshCustomer` bilan bir qoida). Unga qarz/to'lov gapi aytilmaydi.
          isNew:
            rawOrders.length < ORDERS_LIMIT &&
            !rawOrders.some((o) => o.status !== OrderLifecycleStatus.CANCELLED),
        },
        addresses: this.addressesOf(customer, rawOrders),
        // Shaxsiy ma'lumotlarga rozilik: yo'q bo'lsa Kabinet bir martalik
        // oyna ko'rsatadi; server esa shaxsiy endpointlarni yopadi.
        privacy: {
          consented: hasPrivacyConsent(consentOf?.pdConsentVersion),
          at: consentOf?.pdConsentAt ?? null,
          // Oynadagi aksiya belgisi — SMS yoqilgan, hali rozi emas, voz kechmagan.
          askPromo: smsOn && !consentOf?.promoSmsConsentAt && consentOf?.smsOptOut !== true,
        },
        ratings,
        account: {
          debt: debt > 0.5 ? debt : 0,
          debtDue: formatBusinessDay(customer.debtDueAt),
          debtOverdueDays: debt > 0.5 ? overdueDays(customer.debtDueAt) : null,
          openDue: list
            .filter((o) => !o.closed)
            .reduce((sum, o) => sum + o.remaining, 0),
          canPayOnline,
        },
        // Faol buyurtmalar — bosh ekrandagi katta karta: «gilamim qayerda?»
        active: orders
          .filter((o) => !CLOSED.includes(o.status))
          .slice(0, 5)
          .map((o) => {
            const schedule = customerScheduleFact(o);
            return {
              ...this.summary(o, settings.rating, arrived, etas, customer.debtDueAt ?? null, advances),
              stages: customerStages(o),
              schedule: schedule ? { label: schedule[0], value: schedule[1] } : null,
            };
          }),
        request: pending
          ? {
              id: pending.id,
              createdAt: formatBusinessDate(pending.createdAt),
              services: (pending.services ?? []).map((s) => s.name),
              // Miqdor bilan («Gilam yuvish», ostida «2 ta, 3,4×5,2; 2×3 m») — bo'lmasa faqat nom.
              items: (pending.services ?? []).map((s) => ({ name: s.name, detail: withoutDots(s.detail ?? null) })),
              // Tahrir — operator hali bog'lanmagan bo'lsa (server ham shu sharti bilan).
              canEdit: CustomerBotRequestService.customerCanEdit(pending),
              draft: {
                fulfillmentMode: pending.fulfillmentMode ?? null,
                orderType: pending.orderType ?? null,
                serviceIds: (pending.services ?? []).map((s) => s.id),
                items: (pending.services ?? []).map((s) => ({ serviceId: s.id, sizes: s.sizes ?? [], count: s.count ?? null, addonIds: (s.addons ?? []).map((a) => a.id) })),
                location:
                  pending.locationLat != null && pending.locationLng != null
                    ? { lat: Number(pending.locationLat), lng: Number(pending.locationLng) }
                    : null,
                addressText: pending.addressText ?? null,
                when: pending.preferredWhen ?? 'agree',
                comment: pending.comment ?? null,
              },
              mode: pending.fulfillmentMode ?? null,
              orderType: pending.orderType ?? null,
              when: requestWhenText(pending.preferredWhen),
              address:
                withoutDots(pending.addressText) ??
                (pending.locationLat != null ? L('Xaritada belgilangan joy', 'Точка на карте', 'Pin on the map') : null),
              // Operator hozir ishlamasa — QACHON qo'ng'iroq qilishi (bot bilan bir matn).
              nextCall:
                pendingSchedule && pendingSchedule.openNow === false && pendingSchedule.next
                  ? operatorCallText(pendingSchedule.next, app === 'en' ? 'en' : locale)
                  : null,
            }
          : null,
        ordering: settings.ordering && !blocked,
        unreadMessages,
        orders: list,
        // Oila a'zosi: kartalar tanlovi (bittasi bo'lsa chizilmaydi), kim
        // ko'ryapti va (egasiga) kim kuzatadi.
        viewer: {
          family: ctx.family,
          cards: cards.map((c) => ({
            ...c,
            current: c.customerId === ctx.customerId,
          })),
          followers,
        },
      };
    });
  }

  async order(ctx: CustomerAppContext, orderNumber: number, app: AppLocale) {
    const locale = baseLocaleOf(app);
    const [rawOrder, company, canPayOnline] = await Promise.all([
      this.orderRepo.findOne({
        where: {
          companyId: ctx.companyId,
          customerId: ctx.customerId,
          orderNumber,
        },
        relations: [...ORDER_RELATIONS, 'customer'],
      }),
      this.companyRepo.findOne({
        where: { id: ctx.companyId },
        select: ['id', 'customerBotSettings', 'bonusProgram'],
      }),
      this.companyClick.isCheckoutReady(ctx.companyId),
    ]);
    if (!rawOrder) throw new NotFoundException('Buyurtma topilmadi');
    const bonusOn = normalizeBonusProgram(company?.bonusProgram).enabled;
    const settings = await this.botSettings(ctx.companyId, company?.customerBotSettings);
    const order = await withPendingWaiver(this.orderRepo.manager, rawOrder);
    const arrived = await this.arrivedLegs(ctx.companyId, [order.id]);
    const advances = await this.advanceRequests(
      ctx.companyId,
      CLOSED.includes(order.status) ? [] : [order.id],
    );
    const etas = await this.etasFor([order], arrived, app === 'en' ? 'en' : locale);
    const requested =
      order.status === OrderLifecycleStatus.CANCELLED && !(order.items ?? []).length
        ? await this.requestedFor(ctx.companyId, order)
        : null;

    return this.inLocale(app, () => {
      const items = [...(order.items ?? [])]
        .sort((a, b) => a.shortId.localeCompare(b.shortId))
        .map((i) => ({ id: i.id, ...customerItemView(order, i) }));
      const schedule = customerScheduleFact(order);
      const summary = this.summary(order, settings.rating, arrived, etas, order.customer?.debtDueAt ?? null, advances);
      return {
        ...summary,
        stages: customerStages(order),
        schedule: schedule ? { label: schedule[0], value: schedule[1] } : null,
        items,
        // Buyumlar hali yo'q — nima kutilayotgani holatga qarab (bot bilan bir).
        itemsEmptyText: customerItemsEmptyText(order),
        // Birlik narxiga kirgan qo'shimchalar — mijoz nega qimmatroq ekanini ko'rsin.
        addons: [
          ...new Set(
            shownAddons(order.serviceAddons, order.items).map((a) =>
              localizedAddonName(a.name, app === 'en' ? 'en' : baseLocaleOf(app)),
            ),
          ),
        ],
        // Ishlar alohida hisoblangan — o'z narxi bilan; aks holda bo'sh.
        works: customerWorkLines(order),
        addonsSeparate: isSeparateAddons(order.addonPricing),
        billing: {
          subtotal: customerTotals(order).subtotal,
          discount: customerTotals(order).discount,
          // Manbasi bilan: foiz, summa, qo'shimcha (kechish) — chek va bot bilan bir.
          discounts: customerDiscountLines(order),
          debtDue:
            order.status === OrderLifecycleStatus.COMPLETED
              ? formatBusinessDay(order.customer?.debtDueAt)
              : null,
          // Bonus kaliti — faqat o'z kartasida va buyurtma hali ochiq bo'lsa.
          bonus: {
            amount: Number(order.bonusAmount) || 0,
            optOut: order.bonusOptOut,
            canToggle:
              bonusOn &&
              !ctx.family &&
              !CLOSED.includes(order.status) &&
              (Number(order.bonusAmount) > 0 || order.bonusOptOut),
          },
        },
        // Tugma faqat ishlaydigan joyda — server qarorni baribir o'zi qiladi.
        // Oldindan to'lovni xodim so'ragan bo'lsa ham (o'lchanmagan buyurtmada
        // qoldiq 0) — havola botdagi `cpay` bilan bitta.
        canPay:
          canPayOnline &&
          !summary.cancelled &&
          // Qoldiq faqat summasi YAKUNIY bo'lganda to'lanadi (botdagi «To'lash»
          // bilan bir qoida): ilgari mashinadagi gilamda tugma chiqar, bosilsa
          // server «hozir amalda emas» derdi.
          ((summary.remaining > 0 &&
            PAYABLE_STATUSES.includes(order.status as OrderLifecycleStatus)) ||
            summary.advancePay != null),
        payMethods: customerPayMethods({ clickReady: canPayOnline }),
        rating:
          order.customerRating != null
            ? { stars: order.customerRating, comment: order.customerRatingComment }
            : null,
        requested,
      };
    });
  }

  /**
   * Buyumsiz bekor qilingan buyurtmada nima so'ralgan edi — so'rovdagi
   * xizmatlar va manzil. Ilgari sahifada faqat «Bekor qilingan» va ikki
   * tugma qolardi — mijoz qaysi buyurtma ekanini ham bilmasdi (egasi,
   * 2026-12-02). So'rovsiz (operator ochgan) buyurtmada — faqat manzil.
   */
  private async requestedFor(
    companyId: string,
    order: Order,
  ): Promise<{ services: string[]; address: string | null } | null> {
    const request = await this.orderRepo.manager
      .getRepository(CustomerOrderRequest)
      .findOne({
        where: { companyId, orderId: order.id },
        select: ['id', 'services', 'addressText'],
      });
    const services = (request?.services ?? []).map((s) =>
      s.detail ? `${s.name}: ${withoutDots(s.detail)}` : s.name,
    );
    const address = order.serviceAddress?.trim() || request?.addressText?.trim() || null;
    return services.length || address ? { services, address: withoutDots(address) } : null;
  }

  /** Narxlar va aloqa — bot «💰 Narxlar» / «📞 Aloqa» bilan bir manbadan. */
  async catalog(ctx: { companyId: string }, app: AppLocale) {
    const locale = baseLocaleOf(app);
    const textLang = app === 'en' ? 'en' : locale;
    const [company, services, works, schedule, ordersDone] = await Promise.all([
      this.companyRepo.findOne({
        where: { id: ctx.companyId },
        select: [
          'id',
          'name',
          'logoUrl',
          'phone',
          'customerPhone',
          'address',
          'telegramBotDescription',
          'attendanceRules',
          'customerBotSettings',
          'contactLinks',
          'timingRules',
          'autoPromiseEnabled',
        ],
      }),
      this.activeServices(ctx.companyId),
      this.portfolio.published(ctx.companyId),
      this.flow.scheduleFor(ctx.companyId),
      // «Biz haqimizda» dagi ishonch raqami — o'ylab topilgan emas, bazadan
      // (`IDX_orders_company_status` bo'yicha arzon sanash).
      this.orderRepo.count({
        where: { companyId: ctx.companyId, status: OrderLifecycleStatus.COMPLETED },
      }),
    ]);
    if (!company) throw new UnauthorizedException();
    const settings = await this.botSettings(ctx.companyId, company.customerBotSettings);
    const pickLocale = (v: { uz: string | null; ru: string | null }) => (locale === 'ru' ? v.ru : v.uz) ?? null;
    // SMS kod bilan kirish bormi — Telegram'da «Boshqa raqam bilan» tugmasi.
    const smsLogin = await this.smsGate.webLoginAvailable(ctx.companyId);

    return this.inLocale(app, () => {
      const contact = companyContactOf(company, settings.hours);
      // Ishga biriktirilgan xizmatning narxi — sexda bo'lsa sex narxi, faqat
      // joyida bajariladigan bo'lsa joyidagi narx (Narxlar bo'limi bilan bir xil).
      const servicePrice = (s: Service) => {
        const mode = offersWorkshop(s)
          ? OrderFulfillmentMode.WORKSHOP
          : OrderFulfillmentMode.ON_SITE;
        const price = catalogUnitPrice(s, mode);
        return Number.isFinite(price) && price > 0 ? formatUnitRate(price, s.unitType) : null;
      };
      const portfolio = works.map((w) => ({
        id: w.id,
        before: w.beforePhoto,
        after: w.afterPhoto,
        title: w.title,
        description: w.description,
        service:
          w.service && w.service.isActive
            ? { id: w.service.id, name: localizedService(w.service, textLang).itemName, price: servicePrice(w.service) }
            : null,
      }));
      const expressOf = (s: Service, mode: OrderFulfillmentMode) => {
        if (mode !== OrderFulfillmentMode.WORKSHOP) return {};
        const express = expressUnitPrice(s);
        return express != null
          ? { expressPrice: formatUnitRate(express, s.unitType), expressRate: express }
          : {};
      };
      const priced = (mode: OrderFulfillmentMode, only: Service[]) =>
        only.map((s) => {
          const price = catalogUnitPrice(s, mode);
          const ok = Number.isFinite(price) && price > 0;
          // Mijozga BUYUM nomi («Gilam»), xizmat nomi — alohida; o'z tilida
          // (kirill va yangi alifbo javob oxirida o'zi o'giriladi).
          const loc = localizedService(s, textLang);
          return {
            id: s.id,
            name: loc.itemName,
            // Bir buyumning turlari Kabinetda bitta karta (`groupServices`).
            groupKey: serviceGroupKey(s),
            itemName: loc.baseItemName,
            variant: loc.variantName,
            // O'lchami va turi ham bor — Kabinet ikki savolda so'raydi.
            ...(loc.parts
              ? { sizeName: loc.parts.size, typeName: loc.parts.type }
              : {}),
            serviceName: loc.name,
            kind: serviceItemKind(s),
            // Rahbar «Xizmatlar» da yozgan tavsif — AI ham shundan gapiradi.
            description: loc.description,
            price: ok ? formatUnitRate(price, s.unitType) : null,
            // Kalkulyator uchun — formatlangan matnni qayta o'qimaslik uchun.
            rate: ok ? price : null,
            // Tezkor narxi — faqat sexda va standartdan farqli bo'lsa.
            ...expressOf(s, mode),
            // Qo'shimcha xizmatlar — faqat sexda va narxi ma'lum xizmatda.
            ...(mode === OrderFulfillmentMode.WORKSHOP && ok && optionalAddons(s.addons).length
              ? {
                  addons: optionalAddons(s.addons).map((a) => ({
                    id: a.id,
                    name: localizedAddonName(a.name, textLang),
                    rate: a.price,
                    price: formatUnitRate(
                      a.price,
                      isPiecePriced(a) ? ServiceUnitType.PIECE : s.unitType,
                    ),
                    ...(isPiecePriced(a) ? { per: 'piece' as const } : {}),
                  })),
                }
              : {}),
            unit: s.unitType,
          };
        });
      return {
        smsLogin,
        workshop: priced(OrderFulfillmentMode.WORKSHOP, services.filter(offersWorkshop)),
        onSite: priced(OrderFulfillmentMode.ON_SITE, services.filter(offersOnSite)),
        portfolio,
        // «Standart / Tezkor» kartalaridagi muddat — bot AI bilan bir hisob.
        leadDays: {
          standard: customerLeadDays(company, OrderType.STANDARD),
          express: customerLeadDays(company, OrderType.EXPRESS),
        },
        // Qaysi kun olib ketish mumkin — sex kalendari va bayramlar bilan
        // (`customerSchedule`, bot «Qachon?» qadami bilan BIR qoida).
        pickup: {
          canToday: schedule.canToday,
          canTomorrow: schedule.canTomorrow,
          note: pickupLimitText(schedule, app === 'en' ? 'en' : locale),
        },
        contact: {
          name: contact.name,
          phone: contact.phone,
          phones: contact.phones,
          socials: contact.socials.map((link) => ({
            kind: link.kind,
            display: socialDisplay(link),
            url: socialUrl(link),
          })),
          address: contact.address,
          location: contact.location,
          // Eski Kabinet uchun qoldi; «Biz haqimizda» buni ATAYLAB ishlatmaydi —
          // bu bot tavsifi (BotFather), korxona haqida matn emas.
          description: contact.description,
          about: {
            logoUrl: company.logoUrl ?? null,
            // Logotip shakli — nomli (wordmark) logotip yonida nom qayta yozilmaydi.
            logo: settings.cabinet.logo,
            // Rahbar yozmagan bo'lsa — xizmatlardan yasalgan matn (`defaultAboutText`).
            text:
              pickLocale(settings.cabinet.about) ??
              defaultAboutText({
                kinds: services.map((s) => serviceItemKind(s)),
                workshop: services.some(offersWorkshop),
                onSite: services.some(offersOnSite),
              }),
            tagline: pickLocale(settings.cabinet.tagline),
            foundedYear: settings.ai.foundedYear,
            // Kichik son ishonch bermaydi — `ABOUT_ORDERS_MIN` dan kam bo'lsa yo'q.
            // Mehmon ham ko'radi — aniq son emas, pastga yaxlitlangani ketadi.
            ordersDone: ordersDone >= ABOUT_ORDERS_MIN ? roundDownOrders(ordersDone) : null,
          },
          hours: contact.hours ? hoursText(contact.hours) : null,
          hoursView: hoursView(contact.hours, locale, clockText),
          // Bayram va dam olish kunini ham biladi (oddiy soat tekshiruvi emas).
          openNow: schedule.openNow,
          closedReason: closedReasonText(schedule, app === 'en' ? 'en' : locale),
          nextCall:
            schedule.openNow === false && schedule.next
              ? operatorCallText(schedule.next, app === 'en' ? 'en' : locale)
              : null,
        },
      };
    });
  }

  // ─── Yozish ──────────────────────────────────────────────────────────

  /**
   * Buyurtma so'rovi — botdagi bilan AYNAN bir yo'l
   * (`CustomerBotRequestService.submit`): «Murojaatlar» ga tushadi,
   * operatorga xabar ketadi, soxta so'rov to'sig'i va «bitta ochiq
   * so'rov» qoidasi o'sha yerda.
   */
  async submitRequest(ctx: CustomerAppContext, input: CustomerAppRequestInput) {
    const company = await this.companyRepo.findOne({
      where: { id: ctx.companyId },
      select: ['id', 'customerBotSettings'],
    });
    if (!(await this.botSettings(ctx.companyId, company?.customerBotSettings)).ordering) {
      throw new ForbiddenException('Buyurtma qabul qilinmaydi');
    }
    const customer = await this.customerRepo.findOne({
      where: { id: ctx.customerId, companyId: ctx.companyId },
      select: ['id', 'fullName', 'phoneNumber'],
    });
    if (!customer) throw new UnauthorizedException();

    const mode = input.fulfillmentMode;
    const { services, orderType } = await this.requestServices(ctx.companyId, input);

    const result = await this.requests.submit({
      companyId: ctx.companyId,
      chatId: ctx.chatId,
      customerId: customer.id,
      phone: customer.phoneNumber,
      fullName: customer.fullName,
      telegramUsername: null,
      fulfillmentMode: mode,
      orderType,
      services,
      location: input.location,
      addressText: input.addressText?.trim().slice(0, 300) || null,
      when: input.when,
      comment: input.comment?.trim().slice(0, 500) || null,
      via: 'app',
      promoCode: input.promoCode?.trim() || null,
      // Brauzerda AI suhbati murojaati bo'lsa — shu so'rov uni to'ldiradi.
      aiChatId: ctx.sessionId ? kabinetChatId(ctx.selfId) : null,
    });
    if (!result.ok && result.reason === 'promo') {
      // Xodim ekrani bilan bir shakl (`promoRejectionOf`) — sabab kodi.
      throw new BadRequestException({
        message: 'Promokod qo‘llanmadi',
        code: 'promo_rejected',
        reason: result.promoReason,
      });
    }
    if (!result.ok && result.reason === 'blocked') {
      throw new ForbiddenException('Buyurtma qabul qilinmaydi');
    }
    if (!result.ok && result.reason === 'outside_area') {
      throw new BadRequestException({
        message: 'Bu manzilga hozircha xizmat ko‘rsatmaymiz',
        code: 'OUTSIDE_SERVICE_AREA',
        phone: result.phone,
      });
    }
    if (!result.ok) throw new ConflictException('Ochiq so‘rov bor');
    // «Xabarlar» da tasdiq — ilgari lentaga faqat natija («ochildi» /
    // «javob bermadingiz») tushardi, yuborgan zahoti hech narsa yo'q edi.
    await this.feed.record(ctx.companyId, {
      customerId: customer.id,
      kind: 'received',
      title: { uz: 'So‘rovingiz qabul qilindi', ru: 'Заявка принята' },
      note: {
        uz: 'Operator tez orada siz bilan bog‘lanadi.',
        ru: 'Оператор скоро свяжется с вами.',
      },
      dedupeKey: `req:${result.requestId}:received`,
    });
    return { ok: true as const, requestId: result.requestId };
  }

  /**
   * Kabinetdan birinchi buyurtmaga kanal bonusi bormi — forma tepasida
   * aytiladi. Qo'llash murojaat buyurtmaga bog'langanda (bu faqat ko'rsatish).
   */
  async promoBonus(ctx: CustomerAppContext) {
    const [bonus, friend] = await Promise.all([
      this.promotions.channelBonusFor(this.customerRepo.manager, {
        companyId: ctx.companyId,
        customerId: ctx.customerId,
        via: 'app',
      }),
      this.friendInvite(ctx),
    ]);
    return {
      bonus: bonus ? promoView(bonus) : null,
      friend: friend
        ? { referrer: friend.referrerName || null, promotion: promoView(friend.program) }
        : null,
    };
  }

  /**
   * Do'st havolasi bilan kelgan, hali buyurtmasi yo'q mijoz — Kabinet ham
   * aytsin (bosh sahifa, forma, «Xabarlar»). Bot taklif xabarini faqat
   * chatga yuboradi: o'shanda mijoz kartasi hali yo'q bo'lishi mumkin, lenta
   * esa kartaga bog'langan. Shu sabab lenta yozuvi shu yerda — birinchi
   * ko'rilganda, kalit bilan bir marta (`referralCodeFor` ham GET'da yozadi).
   * Rad etilgan variant: botdagi «kontakt ulandi» ilmog'i — Kabinetga SMS
   * kod bilan kirgan mijozda ishlamasdi. Oila a'zosining kartasida — yo'q:
   * taklif O'Z kartasiga.
   */
  private async friendInvite(ctx: CustomerAppContext) {
    if (ctx.family) return null;
    const own = await this.customerRepo.findOne({
      where: { id: ctx.customerId, companyId: ctx.companyId },
      select: ['id', 'telegramChatId'],
    });
    const chatIds = [own?.telegramChatId, ctx.chatId].filter((c): c is string => Boolean(c));
    const invite = await pendingFriendInvite(this.customerRepo.manager, {
      companyId: ctx.companyId,
      customerId: ctx.customerId,
      chatIds,
    });
    if (!invite) return null;
    const text = (lang: BotLocale) =>
      withBotLocale(lang, () => ({
        title: invite.referrerName
          ? L(`${invite.referrerName} sizni taklif qildi`, `${invite.referrerName} пригласил(а) вас`)
          : L('Siz do‘st taklifi bilan keldingiz', 'Вы пришли по приглашению друга'),
        label: L('Birinchi buyurtmangizga', 'На первый заказ'),
        reward: CUSTOMER_COPY.promoReward(invite.program),
        note: L(
          'Hech narsa kiritish shart emas — narx aniqlangach o‘zi qo‘llanadi.',
          'Ничего вводить не нужно — применится, когда цена будет известна.',
        ),
      }));
    const uz = text('uz');
    const ru = text('ru');
    await this.feed.record(ctx.companyId, {
      customerId: ctx.customerId,
      kind: 'other',
      title: { uz: `${uz.title} 🎁`, ru: `${ru.title} 🎁` },
      facts: { uz: [[uz.label, uz.reward]], ru: [[ru.label, ru.reward]] },
      note: { uz: uz.note, ru: ru.note },
      dedupeKey: `referral:${invite.referralId}:invited`,
    });
    return invite;
  }

  /** «Tekshirish»: kod shu mijozga yaraydimi (bog'lashda yana tekshiriladi). */
  async checkPromo(ctx: CustomerAppContext, code: string) {
    const normalized = normalizePromoCode(code);
    if (!PROMO_CODE_PATTERN.test(normalized)) {
      return { ok: false as const, reason: 'not_found' as const };
    }
    const check = await this.promotions.checkCodeForCustomer(this.customerRepo.manager, {
      companyId: ctx.companyId,
      customerId: ctx.customerId,
      code: normalized,
    });
    return check.ok
      ? { ok: true as const, promotion: promoView(check.promotion) }
      : { ok: false as const, reason: check.reason };
  }

  /**
   * «Do'stingizni taklif qiling» — shartlar, shaxsiy havola, mukofot va
   * taklif qilinganlar. Faqat O'Z kartasida: oila a'zosining kartasidan
   * ulashilgan havola o'sha odamga mukofot yozardi (u bilmagan holda).
   * Bot ulanmagan korxonada havola yo'q — dastur ham ko'rsatilmaydi.
   */
  async referral(ctx: CustomerAppContext) {
    if (ctx.family) return { program: null };
    const m = this.customerRepo.manager;
    const [program, company] = await Promise.all([
      activeReferralProgram(m, ctx.companyId),
      this.companyRepo.findOne({
        where: { id: ctx.companyId },
        select: ['id', 'telegramBotUsername'],
      }),
    ]);
    const bot = companyBotDeepLink(company?.telegramBotUsername);
    const summary = await referrerSummary(m, ctx.companyId, ctx.customerId);
    // Dastur to'xtagan yoki limiti tugagan — taklif yo'q, lekin ishlab
    // topilgan mukofot keyingi buyurtmada baribir qo'llanadi: ko'rinib tursin.
    if (!program || !bot) return { program: null, reward: summary.reward };
    const code = await referralCodeFor(m, ctx.companyId, ctx.customerId);
    return {
      program: {
        friend: promoView(program),
        referrerAmount: program.referrerRewardAmount,
        referrerDays: program.referrerValidDays ?? 90,
      },
      link: `${bot}?start=${REFERRAL_START_PREFIX}${code}`,
      ...summary,
    };
  }

  /**
   * So'rov xizmatlari SERVERDAN: nomi muzlatiladi, boshqa korxonaniki yoki
   * shu turda bajarilmaydigani tashlanadi — mijozga ishonilmaydi. Miqdor
   * (`detail`) operator uchun matn, `sizes`/`count` — tahrir formasi uchun.
   */
  private async requestServices(companyId: string, input: CustomerAppRequestInput) {
    const all = await this.activeServices(companyId);
    const mode = input.fulfillmentMode;
    const fits = (s: Service) =>
      mode === OrderFulfillmentMode.ON_SITE
        ? offersOnSite(s)
        : mode === OrderFulfillmentMode.WORKSHOP
          ? offersWorkshop(s)
          : true;
    if (mode && !all.some(fits)) {
      throw new BadRequestException('Bu yuvish turi mavjud emas');
    }
    const wanted = new Set(input.serviceIds);
    const chosen = all.filter((s) => wanted.has(s.id) && fits(s));
    // Tur faqat sexda va tanlanganlardan birida tezkor narx bo'lsa (forma ham
    // shunda so'raydi) — aks holda tezkor standart narxda va'da qilinardi.
    const typed =
      mode === OrderFulfillmentMode.WORKSHOP && chosen.some((s) => expressUnitPrice(s) != null);
    return {
      orderType: typed ? (input.orderType ?? null) : null,
      services: chosen.map((s) => {
        const item = input.items?.find((i) => i.serviceId === s.id);
        const sizes = (item?.sizes ?? []).filter((z) => z.w > 0 && z.l > 0).slice(0, 20);
        // Faqat sexda; nom va narx katalogdan. Matnga ham kiradi — operator
        // ro'yxati, xabarnoma va mijozning so'rov kartasi `detail` ni ko'rsatadi.
        const addons =
          mode === OrderFulfillmentMode.WORKSHOP
            ? optionalAddons(s.addons).filter((a) => item?.addonIds?.includes(a.id))
            : [];
        return {
          id: s.id,
          name: s.name,
          itemName: serviceItemName(s),
          detail:
            [requestItemDetail(item, s.unitType), ...addons.map((a) => a.name)].filter(Boolean).join(', ') || null,
          ...(sizes.length ? { sizes } : {}),
          ...(item?.count ? { count: item.count } : {}),
          ...(addons.length ? { addons } : {}),
        };
      }),
    };
  }

  /** O'z so'rovini o'zgartirish — faqat operator hali bog'lanmagan bo'lsa (bot servisi qoidasi). */
  async updateRequest(ctx: CustomerAppContext, requestId: string, input: CustomerAppRequestInput) {
    const { services, orderType } = await this.requestServices(ctx.companyId, input);
    const ok = await this.requests.updateByCustomer(ctx.companyId, ctx.customerId, requestId, {
      fulfillmentMode: input.fulfillmentMode,
      orderType,
      services,
      location: input.location,
      addressText: input.addressText?.trim().slice(0, 300) || null,
      when: input.when,
      comment: input.comment?.trim().slice(0, 500) || null,
    });
    if (!ok) {
      throw new ConflictException({
        message: 'Operator siz bilan bog‘langan — o‘zgartirish uchun unga qo‘ng‘iroq qiling',
        code: 'REQUEST_LOCKED',
      });
    }
    return { ok: true as const, requestId };
  }

  async cancelRequest(ctx: CustomerAppContext, requestId: string) {
    const ok = await this.requests.cancelByCustomer(
      ctx.companyId,
      ctx.customerId,
      requestId,
    );
    if (!ok) throw new NotFoundException('So‘rov topilmadi');
    // «Xabarlar» dagi «bekor qilindi» yozuvi — `cancelByCustomer` da (bot bilan bitta).
    return { ok: true as const };
  }

  /** Ism va qo'shimcha raqam — `CustomerProfileService` (bot bilan bitta qoida). */
  async updateProfile(
    ctx: CustomerAppContext,
    dto: { fullName?: string; phone2?: string },
  ) {
    this.assertOwnCard(ctx);
    const res = await this.profile.update(ctx.companyId, ctx.customerId, {
      fullName: dto.fullName,
      phone2: dto.phone2 === undefined ? undefined : dto.phone2 || null,
    });
    if (!res.ok) {
      throw new BadRequestException({
        message:
          res.error === 'name'
            ? 'Ism 2–60 belgidan iborat bo‘lsin'
            : res.error === 'phone2_same'
              ? 'Qo‘shimcha raqam asosiy raqamdan farq qilsin'
              : 'Raqam noto‘g‘ri',
        code: `PROFILE_${res.error.toUpperCase()}`,
      });
    }
    return { ok: true as const };
  }

  /**
   * «Maxfiylik siyosati» — korxona nomi va telefoni bilan (ma'lumot egasi
   * korxona). Mehmonga ham ochiq: kirishdan OLDIN o'qiladi.
   */
  async privacyPolicy(scope: { companyId: string }, app: AppLocale) {
    const company = await this.companyRepo.findOne({
      where: { id: scope.companyId },
      select: ['id', 'name', 'phone', 'customerPhone'],
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    const raw = company.customerPhone?.trim() || company.phone?.trim() || null;
    const phone = raw ? prettyPhone(raw) : null;
    return this.inLocale(app, () => ({
      version: PRIVACY_POLICY_VERSION,
      updatedAt: PRIVACY_POLICY_DATE,
      ...privacyPolicyText(app === 'en' ? 'en' : baseLocaleOf(app), { name: company.name.trim(), phone }),
    }));
  }

  /**
   * Shaxsiy ma'lumotlarga rozilik — O'Z kartasiga (`selfId`), oila a'zosining
   * kartasi ko'rilayotgan bo'lsa ham. Aksiya belgisi — mavjud yozuvchi orqali
   * (`kabinet`); voz kechgan mijozda jim o'tkaziladi (rozilikni buzmaydi).
   */
  async acceptPrivacy(ctx: CustomerAppContext, promoSms: boolean) {
    const res = await this.profile.setPrivacyConsent(ctx.companyId, ctx.selfId, {
      version: PRIVACY_POLICY_VERSION,
      channel: (ctx.sessionId ? 'web' : 'telegram') satisfies PrivacyConsentChannel,
    });
    if (res === 'not_found') throw new NotFoundException('Mijoz topilmadi');
    // Kabinetga birinchi kirish — «Xabarlar» bo'sh turmasin, nima chiqishini
    // aytadi. Bir marta (kalit), rozilik qayta so'ralsa ham takrorlanmaydi.
    await this.feed.record(ctx.companyId, {
      customerId: ctx.selfId,
      kind: 'welcome',
      title: { uz: 'Xush kelibsiz!', ru: 'Добро пожаловать!' },
      note: {
        uz: 'Buyurtmalaringiz holati, to‘lov va eslatmalar shu yerda chiqadi.',
        ru: 'Здесь будут статусы заказов, оплаты и напоминания.',
      },
      dedupeKey: `welcome:${ctx.companyId}:${ctx.selfId}`,
    });
    if (promoSms) {
      await this.profile
        .setPromoSmsConsent(ctx.companyId, ctx.selfId, true)
        .catch(() => undefined);
    }
    return { ok: true as const };
  }

  /** Aksiya SMS'iga rozilik — faqat O'Z kartasida (oila a'zosi emas). */
  async setPromoSmsConsent(ctx: CustomerAppContext, consent: boolean) {
    this.assertOwnCard(ctx);
    const res = await this.profile.setPromoSmsConsent(ctx.companyId, ctx.customerId, consent);
    if (res === 'not_found') throw new NotFoundException('Mijoz topilmadi');
    if (res === 'opted_out') {
      throw new BadRequestException({
        message: 'Siz SMS olishdan voz kechgansiz — operator orqali qaytariladi',
        code: 'PROMO_SMS_OPTED_OUT',
      });
    }
    return { ok: true as const, consent };
  }

  /**
   * Asosiy raqamni almashtirish — yangi raqam SMS kod bilan TASDIQLANGANDAN
   * keyin (`CustomerAppLoginService.verifyPhoneChange`). Qoida bot bilan BITTA
   * (`CustomerProfileService.changePhone`): boshqa kartadagi raqam — rad.
   */
  applyVerifiedPhone(companyId: string, customerId: string, phone: string) {
    return this.profile.changePhone(companyId, customerId, phone, { via: 'sms' });
  }

  /**
   * Telegram'dagi Kabinetdan «Chiqish» — shu Telegram hisobdan uziladi
   * (`CustomerProfileService.unlinkTelegram`). Brauzerda — `logout`.
   */
  async unlinkTelegram(ctx: CustomerAppContext) {
    this.assertOwnCard(ctx);
    if (!ctx.chatId) {
      throw new BadRequestException({ message: 'Telegram ulanmagan', code: 'NOT_TELEGRAM' });
    }
    await this.profile.unlinkTelegram(ctx.companyId, ctx.selfId, ctx.chatId);
    return { ok: true as const };
  }

  /** Keyingi kontakt — asosiy raqamni almashtirish uchun (bot uni iste'mol qiladi). */
  startPhoneChange(ctx: CustomerAppContext) {
    this.assertOwnCard(ctx);
    // Raqam Telegram «Kontaktni ulashish» bilan tasdiqlanadi — brauzerda yo'q.
    if (!ctx.chatId) {
      throw new BadRequestException({
        message: 'Raqamni almashtirish uchun korxonaga qo‘ng‘iroq qiling',
        code: 'PHONE_CHANGE_TELEGRAM_ONLY',
      });
    }
    markKabinetPhoneChangeIntent(ctx.companyId, ctx.chatId);
    return { ok: true as const };
  }

  /** Bekor qilish sababi — botdagi bilan bir qoida (ixtiyoriy, bir marta). */
  async cancelReason(
    ctx: CustomerAppContext,
    requestId: string,
    reason: CustomerCancelReason,
  ) {
    await this.requests.setCancelReason(ctx.companyId, ctx.customerId, requestId, reason);
    return { ok: true as const };
  }

  /**
   * «To'lash» — botdagi tugmalar bilan BITTA qaror
   * (`TelegramCustomerFlowService.resolvePayLink`). Ilova faqat natijani
   * ko'rsatadi va havolani ochadi.
   */
  async pay(ctx: CustomerAppContext, orderNumber: number, fullBalance: boolean) {
    const [customer, order, company] = await Promise.all([
      this.customerRepo.findOne({
        where: { id: ctx.customerId, companyId: ctx.companyId },
      }),
      this.orderRepo.findOne({
        where: {
          companyId: ctx.companyId,
          customerId: ctx.customerId,
          orderNumber,
        },
        select: ['id'],
      }),
      this.companyRepo.findOne({
        where: { id: ctx.companyId },
        select: ['id', 'telegramBotUsername'],
      }),
    ]);
    if (!customer) throw new UnauthorizedException();
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (!(await this.companyClick.isCheckoutReady(ctx.companyId))) {
      return { kind: 'unavailable' as const };
    }
    const d = await this.flow.resolvePayLink(customer, order.id, {
      fullBalance,
      returnUrl: companyBotDeepLink(company?.telegramBotUsername),
    });
    if (d.kind !== 'link') return d;
    return {
      kind: 'link' as const,
      url: d.url,
      amount: d.amount,
      remaining: d.remaining,
    };
  }

  /**
   * Baho — botdagi yulduzlar bilan bir xil (`CustomerRatingService`):
   * bir marta, past bahoda izoh, sifat qo'ng'irog'i shu hodisadan.
   * Ilovada yulduz va izoh BIRGA keladi, shuning uchun past baho hodisasi
   * izoh bilan darhol yoziladi (botdagidek keyingi xabarni kutmaydi).
   */
  async rate(
    ctx: CustomerAppContext,
    orderNumber: number,
    stars: number,
    comment: string | null,
    reason: RatingReason | null = null,
    itemIds: string[] = [],
  ) {
    const company = await this.companyRepo.findOne({
      where: { id: ctx.companyId },
      select: ['id', 'customerBotSettings'],
    });
    if (!sanitizeCustomerBotSettings(company?.customerBotSettings).rating) {
      throw new ForbiddenException('Baho o‘chirilgan');
    }
    const order = await this.ownOrderWithItems(ctx, orderNumber);
    const res = await this.rating.rate(ctx.customerId, order.id, stars);
    if (res === 'not_found') throw new BadRequestException('Baholab bo‘lmaydi');
    if (res === 'already') throw new ConflictException('Allaqachon baholangan');
    const text = comment?.trim() || null;
    // Past baho — hodisa izoh bilan (yo'q bo'lsa izohsiz) shu yerda yoziladi;
    // yuqori bahoda izoh ixtiyoriy qo'shimcha.
    // Past bahoning SABABI va BUYUMI — botdagi tugmalar bilan bir yo'l;
    // izohdan OLDIN yoziladi, hodisa (shikoyat) ularni o'zi bilan olib ketadi.
    if (res === 'ask_comment') {
      if (reason) await this.rating.setReason(ctx.customerId, order.id, reason);
      const ids = ownItemIds(order, itemIds);
      if (ids.length) await this.rating.setItems(ctx.customerId, order.id, ids);
    }
    if (res === 'ask_comment' || text) {
      await this.rating.comment(ctx.customerId, order.id, text);
    }
    return { ok: true as const };
  }

  /**
   * «Shikoyat qilish» — baho qo'yilgandan keyin ham, yakunlanganidan 30 kun
   * ichida. Botdagi «⚠️ Shikoyat qilish» bilan BITTA yo'l
   * (`CustomerRatingService.startComplaint` → baho 1, «Shikoyatim bor»):
   * hodisa sifat shikoyatini ochadi yoki ochig'iga qo'shiladi. Ilovada sabab
   * va izoh birga keladi, shuning uchun botdagi «kutish» qadami yo'q —
   * bo'sh shikoyat qabul qilinmaydi (bahoni bekorga 1 ga tushirmasin).
   */
  async complain(
    ctx: CustomerAppContext,
    orderNumber: number,
    reason: RatingReason | null,
    comment: string | null,
    itemIds: string[] = [],
  ) {
    const text = comment?.trim() || null;
    if (!reason && !text) throw new BadRequestException('Sabab yoki izoh yozing');
    const order = await this.ownOrderWithItems(ctx, orderNumber);
    if (!isComplainable(order)) {
      throw new BadRequestException('Bu buyurtmaga shikoyat qilib bo‘lmaydi');
    }
    if (!(await this.rating.startComplaint(ctx.customerId, order.id))) {
      throw new BadRequestException('Bu buyurtmaga shikoyat qilib bo‘lmaydi');
    }
    if (reason) await this.rating.setReason(ctx.customerId, order.id, reason);
    const ids = ownItemIds(order, itemIds);
    if (ids.length) await this.rating.setItems(ctx.customerId, order.id, ids);
    await this.rating.comment(ctx.customerId, order.id, text);
    return { ok: true as const };
  }

  private async ownOrderWithItems(ctx: CustomerAppContext, orderNumber: number) {
    const order = await this.orderRepo.findOne({
      where: {
        companyId: ctx.companyId,
        customerId: ctx.customerId,
        orderNumber,
      },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return order;
  }

  /**
   * To'lovlarim — faqat O'Z buyurtmalarining to'lovlari (korxona + mijoz
   * bilan chegaralangan). Kim qabul qilgani, kassa — mijozga kerak emas.
   */
  async payments(ctx: CustomerAppContext) {
    const rows = await this.orderRepo.manager
      .createQueryBuilder(Payment, 'p')
      .innerJoin('p.order', 'o')
      .where('p.company_id = :cid', { cid: ctx.companyId })
      .andWhere('o.company_id = :cid', { cid: ctx.companyId })
      .andWhere('o.customer_id = :cust', { cust: ctx.customerId })
      .andWhere('p.status IN (:...st)', {
        st: [PaymentStatus.COMPLETED, PaymentStatus.PENDING, PaymentStatus.REFUNDED],
      })
      // Ochiq onlayn Click havolasi — to'lov EMAS (mijoz hali to'lamagan).
      // Kutilayotgani faqat mijoz pulni BERGAN, kassa hali tasdiqlamagani.
      .andWhere("NOT (p.status = :pending AND p.external_provider IS NOT NULL)", {
        pending: PaymentStatus.PENDING,
      })
      .select([
        'p.id AS id',
        'p.amount AS amount',
        'p.payment_method AS method',
        'p.type AS type',
        'p.status AS status',
        'COALESCE(p.confirmed_at, p.created_at) AS at',
        'o.order_number AS "orderNumber"',
      ])
      .orderBy('at', 'DESC')
      .limit(50)
      .getRawMany<{
        id: string;
        amount: string;
        method: string;
        type: string;
        status: string;
        at: Date;
        orderNumber: number;
      }>();
    return rows.map((r) => ({
      id: r.id,
      amount: Number(r.amount) || 0,
      method: r.method,
      type: r.type,
      // Qo'lda yozilgan PENDING — mijoz pulni BERGAN, faqat xodim hali
      // kassaga topshirmagan / kassir tekshirmagan: bu korxonaning ICHKI
      // ishi, mijozga «tasdiq kutilmoqda» deyilmaydi (u `paidAmount` ga ham
      // kirgan — buyurtma kartasi bilan bir xil gapirsin).
      status: r.status === PaymentStatus.PENDING ? PaymentStatus.COMPLETED : r.status,
      at: r.at,
      orderNumber: Number(r.orderNumber),
    }));
  }

  /**
   * Xabarlar — mijozga botda yuborilgan xabarlar nusxasi (Telegram qabul
   * qilganlari), mijoz tilida, eng yangisi tepada. Faqat O'Z xabarlari.
   */
  async messages(ctx: CustomerAppContext, app: AppLocale) {
    const locale = baseLocaleOf(app);
    const [rows, unread] = await Promise.all([
      this.feed.list(ctx.companyId, ctx.customerId),
      this.feed.unreadCount(ctx.companyId, ctx.customerId),
    ]);
    // Lenta uz/ru da saqlanadi (bot tillari). Inglizchada sarlavha TURDAN
    // (`feedTitleEn`), o'zbekcha faktlar va izoh ko'rsatilmaydi — aralash
    // tilli xabar bo'lmasin; kirillda — o'giriladi.
    const result = {
      unread,
      items: rows.map((m) => ({
        id: m.id,
        kind: m.kind,
        orderNumber: m.orderNumber,
        title: app === 'en' ? feedTitleEn(m.kind, m.orderNumber) : (m.title[locale] ?? m.title.uz),
        facts: app === 'en' ? [] : m.facts ? (m.facts[locale] ?? m.facts.uz) : [],
        note: app === 'en' ? null : m.note ? (m.note[locale] ?? m.note.uz) : null,
        at: m.createdAt,
        read: Boolean(m.readAt),
      })),
    };
    return app === 'uz-cyrl' ? cyrillicDeep(result) : app === 'uz-new' ? newLatinDeep(result) : result;
  }

  /** O'qildi — yozuv lenta egasi servisida (`CustomerFeedService`), faqat o'ziniki. */
  async readMessages(ctx: CustomerAppContext, ids?: string[]) {
    await this.feed.markRead(ctx.companyId, ctx.customerId, ids);
    return { ok: true as const };
  }

  /** Kabinet tilida chizish; kirillda javob oxirida o'giriladi (`cyrillicDeep`). */
  private inLocale<T>(app: AppLocale, fn: () => T): T {
    const result = withAppLocale(app, fn);
    return app === 'uz-cyrl' ? cyrillicDeep(result) : app === 'uz-new' ? newLatinDeep(result) : result;
  }

  /** Til — botdagi tanlov bilan BITTA joy (`saveLocale`), ikkala yerda bir xil. */
  async setLocale(ctx: { chatId: string | null }, locale: AppLocale) {
    // Bot uz/ru da yozadi (kirill va inglizchada — o'zbekcha), Kabinet — tanlangan tilda.
    // Brauzerda chat yo'q — til brauzerning o'zida saqlanadi.
    if (ctx.chatId) await this.flow.saveLocale(ctx.chatId, baseLocaleOf(locale), locale);
    return { ok: true as const, locale };
  }

  // ─── Yordamchilar ────────────────────────────────────────────────────

  /**
   * Manzillarim — yangi jadvalsiz: kartadagi manzil va oldingi buyurtmalar
   * manzili. Nuqta faqat ANIQ bo'lsa beriladi: ilova yuborgan nuqta so'rovda
   * «mijoz yuborgan» (aniq) bo'lib yoziladi, operator taxmini esa shunday
   * aniqqa aylanib qolmasin (`pinQuality`).
   */
  private addressesOf(
    customer: Customer,
    orders: Order[],
  ): { key: string; kind: 'home' | 'previous'; address: string; location: { lat: number; lng: number } | null }[] {
    const out: { key: string; kind: 'home' | 'previous'; address: string; location: { lat: number; lng: number } | null }[] = [];
    const seen = new Set<string>();
    const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
    const home = [customer.address, customer.addressDetails]
      .map((x) => x?.trim())
      .filter(Boolean)
      .join(', ');
    const exact =
      customer.locationLat && customer.locationLng && pinQuality(customer.locationSource) === 'exact'
        ? { lat: Number(customer.locationLat), lng: Number(customer.locationLng) }
        : null;
    if (home) {
      out.push({ key: 'home', kind: 'home', address: home, location: exact });
      seen.add(norm(home));
    }
    for (const o of orders) {
      const text = [o.serviceAddress, o.serviceAddressDetails]
        .map((x) => x?.trim())
        .filter(Boolean)
        .join(', ');
      if (!text || seen.has(norm(text))) continue;
      seen.add(norm(text));
      // Oldingi buyurtma manzili — faqat matn (nuqtasi o'sha buyurtmaniki).
      out.push({ key: `o${o.orderNumber}`, kind: 'previous', address: text, location: null });
      if (out.length >= 4) break;
    }
    return out;
  }

  /** Baholar xulosasi — mijoz AI bilan BIR hisob (`companyRatingSummary`). */
  private ratingSummary(companyId: string) {
    return companyRatingSummary(this.orderRepo, companyId);
  }


  private activeServices(companyId: string) {
    return this.serviceRepo.find({
      where: { companyId, isActive: true },
      select: [
        'id',
        'name',
        'pricePerUnit',
        'onSitePricePerUnit',
        'expressPricePerUnit',
        'unitType',
        'fulfillmentScope',
        'description',
        'itemName',
        'variantName',
        'sizeName',
        'typeName',
        'addons',
        'itemKind',
        'translations',
      ],
      order: { name: 'ASC' },
    });
  }

  /** Yetib kelgan bosqichlar — `orderId:leg` (`visitArrivedAt`, taxta bilan bir). */
  /**
   * Xodim so'ragan, hali to'lanmagan OLDINDAN to'lov — ochiq Click havolasi
   * (`PaymentType.ADVANCE`). Mijozning o'zi avans ocha olmaydi, ya'ni bu
   * doim xodim kelishgan summa. Ilgari u faqat bot chatida ko'rinardi:
   * o'lchanmagan buyurtmada qoldiq 0, Kabinetda «To'lash» chiqmasdi.
   */
  private async advanceRequests(
    companyId: string,
    orderIds: string[],
  ): Promise<Map<string, AdvancePay>> {
    const map = new Map<string, AdvancePay>();
    if (!orderIds.length) return map;
    const rows = await this.orderRepo.manager.find(Payment, {
      where: {
        companyId,
        orderId: In(orderIds),
        status: PaymentStatus.PENDING,
        externalProvider: 'click',
        type: PaymentType.ADVANCE,
      },
      order: { createdAt: 'DESC' },
    });
    for (const p of rows) {
      const inProgress = p.externalPrepareId != null;
      const prev = map.get(p.orderId);
      if (prev && (prev.inProgress || !inProgress)) continue;
      map.set(p.orderId, { amount: Number(p.amount) || 0, inProgress });
    }
    return map;
  }

  private async arrivedLegs(companyId: string, orderIds: string[]) {
    const arrived = new Set<string>();
    if (!orderIds.length) return arrived;
    const rows = await this.orderRepo.manager.find(OrderVisit, {
      where: { companyId, orderId: In(orderIds) },
      select: ['id', 'orderId', 'leg', 'arrivedAt', 'confirmedAt', 'buttonAt'],
    });
    for (const v of rows) {
      if (visitArrivedAt(v)) arrived.add(`${v.orderId}:${v.leg}`);
    }
    return arrived;
  }

  /**
   * Kelayotgan xodimgacha yo'l taxmini («3,9 km · 12 daqiqa») — faqat yo'lda
   * va hali yetib kelmagan bo'lsa; joy yoki nuqta bo'lmasa — yo'q (taxmin
   * qilinmaydi). Hisob botdagi xabar bilan bitta (`CustomerEtaService`).
   */
  private async etasFor(orders: Order[], arrived: ReadonlySet<string>, locale: 'uz' | 'ru' | 'en') {
    const out = new Map<string, string>();
    for (const o of orders) {
      const legs = new Set(
        [...arrived].filter((k) => k.startsWith(`${o.id}:`)).map((k) => k.slice(o.id.length + 1)),
      );
      const c = customerCourier(o, legs);
      if (!c || c.state !== 'coming') continue;
      const driverId =
        o.fulfillmentMode === OrderFulfillmentMode.ON_SITE
          ? o.onSiteWasherId
          : o.status === OrderLifecycleStatus.OUT_FOR_DELIVERY
            ? o.deliveryDriverId
            : o.driverId;
      try {
        const leg = await this.eta.forOrder(o, driverId);
        if (leg) out.set(o.id, formatCustomerEtaValue(leg, locale));
      } catch {
        // Taxmin bo'lmasa — ism va telefon yetarli.
      }
    }
    return out;
  }

  private summary(
    o: Order,
    ratingEnabled: boolean,
    arrived: ReadonlySet<string> = new Set(),
    etas: ReadonlyMap<string, string> = new Map(),
    debtDueAt: Date | null = null,
    advances: ReadonlyMap<string, AdvancePay> = new Map(),
  ) {
    const st = customerOrderStatus(o);
    const legs = new Set(
      [...arrived]
        .filter((k) => k.startsWith(`${o.id}:`))
        .map((k) => k.slice(o.id.length + 1)),
    );
    const base = customerCourier(o, legs);
    const courier = base ? { ...base, eta: etas.get(o.id) ?? null } : null;
    // Mijoz uchun «jami» — barcha ayirmalardan (chegirma + kechish) KEYIN.
    const { final: total, paid, remaining } = customerTotals(o);
    const completed = o.status === OrderLifecycleStatus.COMPLETED;
    const doneAt = o.completedAt ?? o.deliveredAt;
    const owes = remaining > 0.5 ? remaining : 0;
    const overdue = completed && owes > 0 ? overdueDays(debtDueAt) : null;
    const closedSt = completed
      ? closedOrderStatus({
          onSite: o.fulfillmentMode === OrderFulfillmentMode.ON_SITE,
          remaining: owes,
          due: formatBusinessDay(debtDueAt),
          overdue,
        })
      : null;
    return {
      orderNumber: o.orderNumber,
      createdAt: o.createdAt,
      status: o.status,
      statusTitle: courier ? courierStatusTitle(courier) : (closedSt?.title ?? st.title),
      statusHint: courier ? courierStatusHint(courier) : (closedSt?.hint ?? st.hint),
      overdueDays: overdue,
      emoji: st.emoji,
      fulfillmentMode: o.fulfillmentMode,
      // Bosqich rasmi — server hal qiladi (olib ketish turi, mashinadami).
      stageScene: customerStageScene(o),
      courier,
      itemKind: customerItemKind(
        (o.items ?? []).map((i) => ({
          serviceName: i.service?.name ?? null,
          kind: i.service ? serviceItemKind(i.service) : null,
          terminal: isTerminalItemStatus(i.itemStatus),
        })),
      ),
      closed: CLOSED.includes(o.status),
      cancelled: o.status === OrderLifecycleStatus.CANCELLED,
      itemCount: (o.items ?? []).filter((i) => !isTerminalItemStatus(i.itemStatus))
        .length,
      total,
      paid,
      remaining: owes,
      // Xodim so'ragan oldindan to'lov (hali to'lanmagan Click havolasi).
      advancePay: advances.get(o.id) ?? null,
      canRate:
        ratingEnabled &&
        completed &&
        o.customerRating == null &&
        (!doneAt || Date.now() - new Date(doneAt).getTime() < RATE_WINDOW_MS),
      // Baho qo'yilgandan keyin ham — botdagi «Shikoyat qilish» bilan bir qoida.
      canComplain: isComplainable(o),
    };
  }
}

type AdvancePay = { amount: number; inProgress: boolean };

/**
 * Yakunlangan, oxirgi 30 kun ichida — mijoz shikoyat qila oladi (botdagi
 * `complainable` bilan bir qoida).
 */
function isComplainable(o: Order): boolean {
  if (o.status !== OrderLifecycleStatus.COMPLETED) return false;
  const at = (o.deliveredAt ?? o.completedAt ?? o.updatedAt)?.getTime?.() ?? 0;
  return Date.now() - at < RATE_WINDOW_MS;
}

/** Mijoz yuborgan buyum id'lari — faqat SHU buyurtmaning tirik buyumlari. */
function ownItemIds(order: Order, ids: string[]): string[] {
  const live = new Set(
    (order.items ?? []).filter((i) => !isTerminalItemStatus(i.itemStatus)).map((i) => i.id),
  );
  return [...new Set(ids)].filter((id) => live.has(id));
}

/** So'rovdagi til — faqat bot tillari, aks holda o'zbekcha. */
/** Mijoz yozgan miqdor matni (o'zbekcha — operator o'qiydi; Kabinetda kirillga o'giriladi). */
export function requestItemDetail(
  item: { count?: number; sizes?: { w: number; l: number }[] } | undefined,
  unit: string | null | undefined,
): string | null {
  if (!item) return null;
  const n = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
  const sizes = (item.sizes ?? []).filter((s) => s.w > 0 && s.l > 0).slice(0, 20);
  // Soni o'lchamlardan ko'p bo'lishi mumkin: Kabinetda «3 ta gilam», o'lchami faqat
  // bittasiniki ma'lum («O'lchamini bilaman», 2026-12-01).
  if (sizes.length) {
    const pieces = Math.max(sizes.length, Math.round(item.count ?? 0));
    const unknown = pieces - sizes.length;
    const tail = unknown > 0 ? ` (${unknown} tasi o'lchamsiz)` : '';
    return `${pieces} ta, ${sizes.map((s) => `${n(s.w)}×${n(s.l)}`).join('; ')} m${tail}`;
  }
  if (item.count && item.count > 0) return `${item.count} ${unit === 'kg' ? 'kg' : 'ta'}`;
  return null;
}

export function requestLocale(raw: unknown): AppLocale {
  return isAppLocale(raw) ? raw : 'uz';
}

/** Inglizcha lenta sarlavhasi — xabar turidan (saqlangan matn uz/ru). */
export function feedTitleEn(kind: string, n: number | null): string {
  const no = n ? ` № ${n}` : '';
  switch (kind) {
    case 'on_way': return `We are on the way for order${no}`;
    case 'arrived': return `We have arrived — order${no}`;
    case 'ready': return `Your order${no} is ready`;
    case 'pickup_reminder': return `You can pick up order${no}`;
    case 'schedule': return `Delivery time set for order${no}`;
    case 'done': return `Order${no} is completed`;
    case 'debt': return 'Payment reminder';
    case 'request': return 'Update on your request';
    case 'opened': return `Order${no} has been created`;
    case 'received': return 'Your request has been received';
    case 'welcome': return 'Welcome!';
    case 'cancelled': return `Order${no} has been cancelled`;
    case 'refund': return `Refund for order${no}`;
    case 'paid': return 'Payment received';
    default: return `Update on order${no}`;
  }
}
