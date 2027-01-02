import { expressUnitPrice } from '../../common/utils/order-pricing.util';
import { withoutDots } from '../../common/utils/without-dots.util';
import {
  localizedAddonName,
  requestAddonFields,
} from '../../common/utils/service-addons.util';
import {
  CUSTOMER_CANCEL_REASONS,
  type CustomerCancelReason,
} from '../../entities/customer-order-request.entity';
import { esc } from './telegram-copy';
import { localizedService, serviceItemName } from '../../common/settings/service-catalog';
import {
  CustomerAddressesService,
  type CustomerAddressView,
} from '../customer-app/customer-addresses.service';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { withCustomerChannels } from '../../common/subscription/customer-channels';
import {
  OrderFulfillmentMode,
  OrderType,
  OrderLifecycleStatus,
  PaymentStatus,
  ServiceUnitType,
} from '../../common/enums';
import {
  CustomerBotSettings,
  RATING_REASONS,
  isRatingReason,
  sanitizeCustomerBotSettings,
} from '../../common/settings/customer-bot';
import {
  customerSchedule,
  type CustomerSchedule,
} from '../../common/settings/customer-schedule';
import { workCalendarOf } from '../../common/settings/work-calendar';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { Service } from '../../entities/service.entity';
import { TelegramChatPref } from '../../entities/telegram-chat-pref.entity';
import { PortfolioItem } from '../../entities/portfolio-item.entity';
import { PENDING_WAIVER_SUM_SQL } from '../payments/waiver-requests.service';
import { withPendingWaiver, withPendingWaivers } from './customer-balance';
import { ONLINE_PAY_PROVIDERS, type OnlinePayProvider } from '../../common/payments/online-provider';
import { CompanyOnlinePayService } from '../rahmat/company-online-pay.service';
import { GeocodeService } from '../driver-tracking/geocode.service';
import { PaymentsService } from '../payments/payments.service';
import {
  BotRequestWhen,
  CustomerBotRequestService,
} from './customer-bot-request.service';
import { CustomerRatingService } from './customer-rating.service';
import { getTelegramBotRuntime } from './telegram-bot-context';
import { TelegramApiService } from './telegram-api.service';
import {
  CUSTOMER_COPY,
  cbtn,
  contactOnlyKeyboard,
  customerKeyboard,
  flowTextKeyboard,
  matchCustomerButton,
  orderLocationKeyboard,
  savedAddressButtons,
  savedAddressTitle,
  parseRateCallback,
  PROMO_SMS_CALLBACK_PREFIX,
  RATE_COMMENT_CALLBACK_PREFIX,
  RATE_REASON_CALLBACK_PREFIX,
  parseRequestCancelReason,
  requestCancelReasonKeyboard,
  parseRateReasonCallback,
  parseRateItemCallback,
  rateItemKeyboard,
  ratingReasonKeyboard,
  COMPLAINT_CALLBACK_PREFIX,
  prospectKeyboard,
  skipOnlyKeyboard,
} from './telegram-customer-copy';
import {
  telegramGeocodeOptions,
  type TelegramGeocodeOption,
} from './telegram-geocode';
import {
  offersOnSite,
  offersWorkshop,
  orderRemaining,
} from './telegram-customer-format';
import {
  BotLocale,
  getBotLocale,
  isBotLocale,
  L,
  withBotLocale,
  type AppLocale,
} from './telegram-locale';
import { formatBusinessDate, formatSom, formatUnitRate } from './telegram-order-format';
import { TelegramSessionService } from './telegram-session.service';
import { CustomerProfileService } from './customer-profile.service';
import { PROMO_CODE_PATTERN } from '../promotions/dto/promotions.dto';
import { normalizePromoCode } from '../promotions/promotion-rules';
import { PromotionsService } from '../promotions/promotions.service';
import { pendingFriendProgram } from '../promotions/referral-rule';
import {
  normalizeUzPhone,
  TgMessage,
  uzPhoneLocalDigits,
} from './telegram.types';

/** Buyurtma so'rovi va baho izohi holatlari (session `state`). */
/** Kartaga yozma rozilik — faqat qisqa, aniq «ha». */
export const CONFIRM_YES_RE =
  /^\s*(ha|xa|ha\s*mayli|mayli|ha,?\s*yuboring|(ha,?\s*)?olib\s*keting|yuboring|yubor|tasdiqlayman|tasdiqlash|to['‘’`]?g['‘’`]?ri|ok|ҳа|ха|майли|юборинг|тасдиқлайман|да|да,?\s*отправляйте|отправляйте|отправить|подтверждаю|верно|всё\s*верно)\s*[.!]*\s*$/i;

export const FLOW = {
  ORDER_CONTACT: 'ord_contact',
  ORDER_NAME: 'ord_name',
  ORDER_MODE: 'ord_mode',
  ORDER_SERVICES: 'ord_services',
  ORDER_LOCATION: 'ord_location',
  /** Matn manzil → geokod taklifidan birini tanlash. */
  ORDER_GEO_PICK: 'ord_geo_pick',
  ORDER_WHEN: 'ord_when',
  ORDER_COMMENT: 'ord_comment',
  ORDER_CONFIRM: 'ord_confirm',
  /** Tasdiq kartasidan «🎟 Promokod kiritish» — kod matni kutiladi. */
  ORDER_PROMO: 'ord_promo',
  RATE_COMMENT: 'rate_comment',
  /** «📍» dan keyin: bu qaysi manzil (Uy / Ishxona / o'z nomi). */
  ADDRESS_LABEL: 'adr_label',
  ADDRESS_NAME: 'adr_name',
} as const;

const FLOW_STATES: string[] = Object.values(FLOW);

export function isFlowState(state: string | null | undefined): boolean {
  return !!state && FLOW_STATES.includes(state);
}

type AddressDraft = {
  companyId: string;
  customerId: string;
  lat: number;
  lng: number;
  address: string;
};

type OrderDraft = {
  companyId: string;
  customerId: string | null;
  phone: string;
  name: string | null;
  mode: OrderFulfillmentMode | null;
  serviceIds: string[];
  location: { lat: number; lng: number } | null;
  useSavedLocation: boolean;
  addressText: string | null;
  /** Matn geokodi takliflari — tanlangach tozalanadi. */
  geocodeHits: TelegramGeocodeOption[] | null;
  when: BotRequestWhen | null;
  comment: string | null;
  /**
   * Oqimning BITTA bot xabari («panel»): tugmali qadamlar uni JOYIDA
   * tahrirlaydi, yozish qadamida eskisi o'chirilib pastda yangisi chiqadi.
   * Ilgari har qadam yangi xabar edi — chatda 7–8 ta xabar to'planardi.
   */
  panelId?: number | null;
  /** AI suhbatdan tuzilgan qoralama — operator so'rov qayerdan kelganini ko'rsin. */
  fromAi?: boolean;
  /** AI suhbatida mijoz so'ragani: tezkor va qo'shimcha xizmatlar. */
  express?: boolean;
  addons?: { serviceId: string; addonId: string }[];
  /** Tekshirilgan promokod (yuborishda yana tekshiriladi). */
  promoCode?: string | null;
  /** Kartadagi ko'rinishi: «BAHOR20 — 20% chegirma». */
  promoLabel?: string | null;
};

/**
 * To'lov ochiq bo'lgan holatlar: o'lchov tugagan (summa yakuniy).
 * Yuvish tugamagan buyurtmada summa hali o'zgarishi mumkin — oldindan
 * to'lov ortiqcha to'lovga aylanardi.
 */
/**
 * «Hammasini to'lash» — xodim kelishgan qismli havola o'rniga butun qoldiq.
 * `payall:<uuid>` = 43 bayt (Telegram chegarasi 64).
 */
export const PAY_ALL_CALLBACK_PREFIX = 'payall:';

export type PayLinkDecision =
  | { kind: 'unavailable' }
  | { kind: 'in_progress'; amount: number }
  | { kind: 'gone'; paid: boolean }
  | {
      kind: 'link';
      orderId: string;
      url: string;
      amount: number;
      remaining: number;
      provider: OnlinePayProvider;
    };

function isCustomerCancelReason(v: string): v is CustomerCancelReason {
  return (CUSTOMER_CANCEL_REASONS as readonly string[]).includes(v);
}

export const PAYABLE_STATUSES: OrderLifecycleStatus[] = [
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.PENDING_STORAGE,
  OrderLifecycleStatus.IN_STORAGE,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
  OrderLifecycleStatus.OUT_FOR_DELIVERY,
  OrderLifecycleStatus.COMPLETED,
];

/** Bitta xabarda ko'pi bilan nechta to'lov tugmasi. */
const MAX_PAY_BUTTONS = 5;

@Injectable()
export class TelegramCustomerFlowService {
  private readonly logger = new Logger(TelegramCustomerFlowService.name);

  constructor(
    private readonly api: TelegramApiService,
    private readonly sessions: TelegramSessionService,
    private readonly requests: CustomerBotRequestService,
    private readonly rating: CustomerRatingService,
    private readonly payments: PaymentsService,
    private readonly onlinePay: CompanyOnlinePayService,
    private readonly geocode: GeocodeService,
    private readonly savedAddresses: CustomerAddressesService,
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
    @InjectRepository(PortfolioItem)
    private readonly portfolioRepo: Repository<PortfolioItem>,
    private readonly profile: CustomerProfileService,
    private readonly promotions: PromotionsService,
    private readonly access: CompanyAccessService,
    private readonly features: CompanyFeaturesService,
  ) {}

  // ─── Sozlama ─────────────────────────────────────────────────────────

  async settingsFor(companyId: string | null): Promise<CustomerBotSettings> {
    if (!companyId) return sanitizeCustomerBotSettings(null);
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'customerBotSettings'],
    });
    // Obuna yangi ishni yopgan bo'lsa «buyurtma» va AI o'chiq ko'rinadi —
    // botdagi har bir buyurtma tugmasi va oqimi shu funksiyaga qaraydi.
    return this.features.withPlan(
      companyId,
      withCustomerChannels(
        sanitizeCustomerBotSettings(company?.customerBotSettings),
        await this.access.customerChannels(companyId),
      ),
    );
  }

  /**
   * Mijozga aytiladigan jadval: bot ish vaqti + sexning ish kalendari
   * (dam olish kunlari, bayramlar) BIRGA — `customerSchedule`. Dam olish
   * kuni ham so'rov qabul qilinadi, faqat «bugun» taklif qilinmaydi va
   * operator qachon bog'lanishi aytiladi.
   */
  async scheduleFor(companyId: string | null): Promise<CustomerSchedule> {
    if (!companyId) {
      return customerSchedule({ hours: null, calendar: null });
    }
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'customerBotSettings', 'attendanceRules'],
    });
    const hours = sanitizeCustomerBotSettings(
      company?.customerBotSettings,
    ).hours;
    const holidays = resolveAttendanceRules(company?.attendanceRules).holidays;
    return customerSchedule({
      hours,
      calendar: workCalendarOf(company?.attendanceRules),
      holidayNames: Object.fromEntries(holidays.map((h) => [h.date, h.name])),
    });
  }

  /**
   * Shu chat uchun buyurtma qabuli: korxona sozlamasi VA soxta so'rov
   * to'sig'i. To'silgan odamga tugma ham ko'rsatilmaydi.
   */
  async orderingFor(
    companyId: string | null,
    chatId: string,
  ): Promise<boolean> {
    if (!companyId) return false;
    const { ordering } = await this.settingsFor(companyId);
    if (!ordering) return false;
    return !(await this.requests.isChatBlocked(companyId, chatId));
  }

  /** Tarifda Kabinet bor (server ham shu bilan ochadi — `assertServing`). */
  hasKabinet(companyId: string): Promise<boolean> {
    return this.features.has(companyId, 'kabinet');
  }

  /**
   * Mijoz botida AI javob beradimi: korxona sozlamasi VA super admin
   * o'chirgichi. Faqat shunda mijozga «oddiy yozing» deyiladi — o'chiq
   * korxonada yozib bo'lmaydigan narsani va'da qilmaymiz.
   */
  async aiChatOn(companyId: string | null): Promise<boolean> {
    if (!companyId) return false;
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'customerBotSettings', 'aiEnabled'],
    });
    if (!company || company.aiEnabled === false) return false;
    return (
      await this.features.withPlan(
        companyId,
        withCustomerChannels(
          sanitizeCustomerBotSettings(company.customerBotSettings),
          await this.access.customerChannels(companyId),
        ),
      )
    ).ai.enabled;
  }

  /** Nashr qilingan portfolio bormi — «🖼 Ishlarimiz» tugmasi shunga qarab. */
  async hasWorks(companyId: string | null): Promise<boolean> {
    if (!companyId) return false;
    return (
      (await this.portfolioRepo.count({
        where: { companyId, published: true },
      })) > 0
    );
  }

  // ─── Til ─────────────────────────────────────────────────────────────

  async storedLocale(chatId: string): Promise<BotLocale | null> {
    const pref = await this.prefRepo.findOne({ where: { chatId } });
    return pref && isBotLocale(pref.locale) ? pref.locale : null;
  }

  /**
   * Til — bot uchun `locale` (uz/ru), Kabinet uchun `app` (kirill, inglizcha
   * ham). Botda tanlansa `app` tozalanadi — oxirgi tanlov ikkalasida ham.
   */
  async saveLocale(
    chatId: string,
    locale: BotLocale,
    app: AppLocale | null = null,
  ): Promise<void> {
    await this.prefRepo.save({ chatId, locale, appLocale: app });
  }

  async sendLanguagePicker(chatId: string): Promise<void> {
    await this.api.sendMessage(chatId, CUSTOMER_COPY.languagePick(), {
      replyMarkup: this.api.inlineKeyboard([
        [
          { text: '🇺🇿 O‘zbekcha', callback_data: 'lang:uz' },
          { text: '🇷🇺 Русский', callback_data: 'lang:ru' },
        ],
      ]),
    });
  }

  /**
   * Til almashgach yangi tildagi klaviatura qaytariladi — eski tugmalar
   * baribir taniladi (`matchCustomerButton` ikkala tilni ko'radi).
   */
  async applyLanguage(
    chatId: string,
    locale: BotLocale,
    keyboard: () => Promise<Record<string, unknown>>,
  ): Promise<void> {
    await this.saveLocale(chatId, locale);
    await withBotLocale(locale, async () => {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.languageSet(), {
        replyMarkup: await keyboard(),
      });
    });
  }

  // ─── Buyurtma so'rovi ────────────────────────────────────────────────

  async startOrder(
    chatId: string,
    ctx: {
      companyId: string | null;
      customer: Customer | null;
      keyboard: Record<string, unknown>;
    },
  ): Promise<void> {
    if (!ctx.companyId) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: ctx.keyboard,
      });
      return;
    }
    const settings = await this.settingsFor(ctx.companyId);
    const blocked = await this.requests.isChatBlocked(ctx.companyId, chatId);
    if (!settings.ordering || blocked) {
      const company = await this.companyRepo.findOne({
        where: { id: ctx.companyId },
        select: ['id', 'phone', 'customerPhone'],
      });
      await this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.orderingDisabled(
          company?.customerPhone?.trim() || company?.phone?.trim() || null,
        ),
        { replyMarkup: ctx.keyboard },
      );
      return;
    }

    const draft: OrderDraft = {
      companyId: ctx.companyId,
      customerId: ctx.customer?.id ?? null,
      phone: ctx.customer?.phoneNumber ?? '',
      name: ctx.customer?.fullName ?? null,
      mode: null,
      serviceIds: [],
      location: null,
      useSavedLocation: false,
      addressText: null,
      geocodeHits: null,
      when: null,
      comment: null,
    };

    if (!ctx.customer) {
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_CONTACT,
        CUSTOMER_COPY.orderAskContact(),
        contactOnlyKeyboard(),
      );
      return;
    }
    if (
      await this.rejectIfPending(
        chatId,
        draft.companyId,
        ctx.customer.id,
        ctx.keyboard,
      )
    ) {
      return;
    }
    await this.askMode(chatId, draft);
  }

  /**
   * AI suhbatidan buyurtma: oddiy oqimning O'SHA to'siqlari (buyurtma
   * yoqilgan, chat to'silmagan, ochiq so'rov yo'q), qoralama AI tekshirgan
   * maydonlar bilan to'ladi va to'g'ridan-to'g'ri TASDIQLASH kartasi
   * chiqadi. Yuborish — mijoz «Yuborish» ni bosgach, `submit` orqali.
   * Raqami ulanmagan mehmon — oddiy oqim (kontakt so'raladi).
   */
  async startOrderFromAi(
    chatId: string,
    ctx: {
      companyId: string;
      customer: Customer | null;
      keyboard: Record<string, unknown>;
    },
    prefill: {
      mode: 'workshop' | 'on_site' | null;
      serviceIds: string[];
      when: BotRequestWhen;
      addressText: string | null;
      comment: string | null;
      express?: boolean;
      addons?: { serviceId: string; addonId: string }[];
    },
    /** AI javobi (HTML) — karta sarlavhasi o'rnida; karta chiqmasa alohida. */
    lead: string | null = null,
  ): Promise<void> {
    const sendLead = async () => {
      if (lead) {
        await this.api.sendMessage(chatId, lead, { replyMarkup: ctx.keyboard });
      }
    };
    const settings = await this.settingsFor(ctx.companyId);
    if (
      !ctx.customer ||
      !settings.ordering ||
      (await this.requests.isChatBlocked(ctx.companyId, chatId))
    ) {
      await sendLead();
      await this.startOrder(chatId, ctx);
      return;
    }
    const pending = await this.requests.pendingRequest(
      ctx.companyId,
      ctx.customer.id,
    );
    if (pending) await sendLead();
    if (
      await this.rejectIfPending(
        chatId,
        ctx.companyId,
        ctx.customer.id,
        ctx.keyboard,
      )
    ) {
      return;
    }
    const hasSaved =
      ctx.customer.locationLat != null && ctx.customer.locationLng != null;
    const draft: OrderDraft = {
      companyId: ctx.companyId,
      customerId: ctx.customer.id,
      phone: ctx.customer.phoneNumber,
      name: ctx.customer.fullName,
      mode:
        prefill.mode === 'on_site'
          ? OrderFulfillmentMode.ON_SITE
          : prefill.mode === 'workshop'
            ? OrderFulfillmentMode.WORKSHOP
            : null,
      serviceIds: prefill.serviceIds,
      location: null,
      // Mijoz manzil yozmagan bo'lsa — kartadagi saqlangan joy.
      useSavedLocation: !prefill.addressText && hasSaved,
      addressText: prefill.addressText,
      geocodeHits: null,
      when: prefill.when,
      // Mijozning o'z so'zi — operator suhbatni ko'rmaydi.
      comment: prefill.comment,
      fromAi: true,
      express: prefill.express,
      addons: prefill.addons,
    };
    await this.askConfirm(chatId, draft, lead);
  }

  /**
   * Kontaktini ulashgan, bazada yo'q odam — darhol so'rov oqimiga (ism
   * qadamidan). Raqam allaqachon tasdiqlangan: qayta so'ralmaydi.
   */
  async startOrderForNewContact(
    chatId: string,
    input: { companyId: string; phone: string; suggestedName: string | null },
  ): Promise<void> {
    const draft: OrderDraft = {
      companyId: input.companyId,
      customerId: null,
      phone: input.phone,
      name: null,
      mode: null,
      serviceIds: [],
      location: null,
      useSavedLocation: false,
      addressText: null,
      geocodeHits: null,
      when: null,
      comment: null,
    };
    await this.askName(
      chatId,
      draft,
      input.suggestedName?.slice(0, 60) || null,
    );
  }

  /** `/bekor` baho izohi paytida — izohsiz yakunlaymiz (baho yo'qolmasin). */
  async finishPendingRating(chatId: string): Promise<void> {
    const session = await this.sessions.get(chatId);
    if (session?.state !== FLOW.RATE_COMMENT) return;
    const orderId = session.payload?.orderId;
    const customerId = session.payload?.customerId;
    if (session.payload?.complaint === true) return; // shikoyat boshlanmagan — baho o'zgarmaydi
    if (typeof orderId === 'string' && typeof customerId === 'string') {
      await this.rating.comment(customerId, orderId, null);
    }
  }

  /**
   * Oqim ichidagi xabar. `true` — xabar shu yerda ishlandi.
   * Asosiy menyu tugmalari bu yerga kelmaydi (servis ularni avval ushlaydi).
   */
  // ─── «📍» → «Manzillarim» (Kabinet bilan BITTA ro'yxat) ─────────────

  /** Nuqtaning manzili («Uzar ko‘chasi, 62»); topilmasa — koordinatasi. */
  async placeName(point: { lat: number; lng: number }): Promise<string> {
    const hit = await this.geocode
      .reverse(point.lat, point.lng)
      .catch(() => null);
    return (
      shortGeoAddress(hit?.displayName) ||
      L('Yuborilgan joy', 'Отправленная точка') +
        ` (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`
    );
  }

  /** Menyudagi «📍» — joy keldi: manzil nomi so'raladi. */
  async askAddressLabel(
    chatId: string,
    input: {
      companyId: string;
      customerId: string;
      lat: number;
      lng: number;
      /** Nomi allaqachon topilgan bo'lsa — xarita xizmati qayta so'ralmaydi. */
      address?: string;
    },
  ): Promise<void> {
    const address = input.address ?? (await this.placeName(input));
    await this.sessions.set(chatId, FLOW.ADDRESS_LABEL, { ...input, address });
    await this.api.sendMessage(chatId, CUSTOMER_COPY.addressAskLabel(address), {
      replyMarkup: this.api.inlineKeyboard([
        [
          { text: `🏠 ${L('Uy', 'Дом')}`, callback_data: 'adr:home' },
          { text: `💼 ${L('Ishxona', 'Работа')}`, callback_data: 'adr:work' },
        ],
        [
          {
            text: `✏️ ${L('Boshqa nom', 'Другое название')}`,
            callback_data: 'adr:other',
          },
        ],
      ]),
    });
  }

  /** `adr:home|work|other` tugmalari. */
  async handleAddressCallback(
    chatId: string,
    data: string,
    mainKeyboard: () => Promise<Record<string, unknown>>,
  ): Promise<void> {
    const session = await this.sessions.get(chatId);
    const p = session?.payload as AddressDraft | null | undefined;
    if (
      !p?.customerId ||
      (session?.state !== FLOW.ADDRESS_LABEL &&
        session?.state !== FLOW.ADDRESS_NAME)
    ) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.cancelled(), {
        replyMarkup: await mainKeyboard(),
      });
      return;
    }
    const label = data.slice('adr:'.length);
    if (label === 'other') {
      await this.sessions.set(chatId, FLOW.ADDRESS_NAME, p);
      await this.api.sendMessage(chatId, CUSTOMER_COPY.addressAskName());
      return;
    }
    if (label !== 'home' && label !== 'work') return;
    await this.saveAddress(chatId, p, label, null, mainKeyboard);
  }

  private async onAddressText(
    chatId: string,
    message: TgMessage,
    payload: Record<string, unknown> | null,
  ): Promise<boolean> {
    const p = payload as AddressDraft | null;
    if (!p?.customerId) return false;
    if (message.location) {
      await this.askAddressLabel(chatId, {
        companyId: p.companyId,
        customerId: p.customerId,
        lat: message.location.latitude,
        lng: message.location.longitude,
      });
      return true;
    }
    const name = (message.text ?? '').replace(/\s+/g, ' ').trim();
    if (!name || name.startsWith('/') || matchCustomerButton(name))
      return false;
    await this.saveAddress(chatId, p, 'other', name.slice(0, 40), null);
    return true;
  }

  private async saveAddress(
    chatId: string,
    p: AddressDraft,
    label: 'home' | 'work' | 'other',
    name: string | null,
    mainKeyboard: (() => Promise<Record<string, unknown>>) | null,
  ): Promise<void> {
    await this.sessions.clear(chatId);
    try {
      const saved = await this.savedAddresses.saveFromBot(
        p.companyId,
        p.customerId,
        {
          label,
          name,
          address: p.address,
          lat: p.lat,
          lng: p.lng,
        },
      );
      await this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.addressSavedNamed(
          savedAddressTitle(saved),
          saved.address,
        ),
        mainKeyboard ? { replyMarkup: await mainKeyboard() } : {},
      );
    } catch (err) {
      // Chegara (10 ta) — sababi o'sha xabar.
      const reason = err instanceof Error ? err.message : '';
      await this.api.sendMessage(
        chatId,
        esc(reason || L('Saqlab bo‘lmadi', 'Не удалось сохранить')),
      );
    }
  }

  async handleMessage(
    chatId: string,
    message: TgMessage,
    state: string,
    payload: Record<string, unknown> | null,
  ): Promise<boolean> {
    if (state === FLOW.RATE_COMMENT) {
      return this.handleRateComment(chatId, message, payload);
    }
    if (state === FLOW.ADDRESS_LABEL || state === FLOW.ADDRESS_NAME) {
      return this.onAddressText(chatId, message, payload);
    }
    const draft = payload as OrderDraft | null;
    if (!draft?.companyId) return false;
    const text = message.text?.trim() ?? '';
    const button = matchCustomerButton(text);

    switch (state) {
      case FLOW.ORDER_CONTACT:
        return this.onContact(chatId, message, draft);
      case FLOW.ORDER_NAME: {
        const name = text.replace(/\s+/g, ' ').trim();
        if (name.length < 2 || name.length > 60 || name.startsWith('/')) {
          await this.askName(chatId, draft, null);
          return true;
        }
        draft.name = name;
        await this.askMode(chatId, draft);
        return true;
      }
      case FLOW.ORDER_LOCATION:
      case FLOW.ORDER_GEO_PICK: {
        if (message.location) {
          draft.location = {
            lat: message.location.latitude,
            lng: message.location.longitude,
          };
          draft.useSavedLocation = false;
          draft.geocodeHits = null;
          await this.askWhen(chatId, draft);
          return true;
        }
        if (state === FLOW.ORDER_LOCATION && text && !button) {
          const list = await this.savedAddressList(draft);
          const hit = savedAddressButtons(list).find(
            (b) => b.text === text.trim(),
          );
          const picked = hit ? list.find((a) => a.id === hit.id) : null;
          if (picked) {
            draft.location = picked.location;
            draft.addressText = picked.full;
            draft.useSavedLocation = false;
            draft.geocodeHits = null;
            await this.askWhen(chatId, draft);
            return true;
          }
        }
        if (state === FLOW.ORDER_LOCATION && button === 'SAVED_LOCATION') {
          draft.useSavedLocation = true;
          draft.location = null;
          draft.geocodeHits = null;
          await this.askWhen(chatId, draft);
          return true;
        }
        if (button === 'SKIP') {
          // manzilni operator so'raydi
          draft.geocodeHits = null;
          await this.askWhen(chatId, draft);
          return true;
        }
        if (text && !text.startsWith('/')) {
          await this.offerGeocodeOrContinue(chatId, draft, text.slice(0, 300));
          return true;
        }
        if (state === FLOW.ORDER_GEO_PICK) {
          await this.showPanel(
            chatId,
            draft,
            FLOW.ORDER_GEO_PICK,
            CUSTOMER_COPY.orderAskGeocodePick(draft.addressText ?? '—'),
            this.geocodePickKeyboard(draft.geocodeHits ?? []),
          );
          return true;
        }
        return false;
      }
      case FLOW.ORDER_PROMO: {
        if (!text || text.startsWith('/') || button) return false;
        await this.onPromoText(chatId, draft, text);
        return true;
      }
      case FLOW.ORDER_COMMENT: {
        if (button !== 'SKIP') {
          if (!text || text.startsWith('/')) return false;
          draft.comment = text.slice(0, 500);
        }
        await this.askConfirm(chatId, draft);
        return true;
      }
      default:
        // Inline tugma kutilayotgan bosqichlarda matn — tugmani eslatamiz.
        return false;
    }
  }

  /**
   * Tasdiq kartasi ochiq turganda mijoz «ha», «yuboring» deb YOZSA — bu
   * «Yuborish» bosilgani (odam shunday qiladi). Ilgari matn AI ga ketardi,
   * u esa yana yangi karta chizib, so'rov hech qachon yuborilmasdi.
   * Boshqa matn («manzilni o'zgartiraman») — odatdagidek AI ga.
   */
  async confirmByText(
    chatId: string,
    text: string,
    mainKeyboard: () => Promise<Record<string, unknown>>,
  ): Promise<boolean> {
    if (!CONFIRM_YES_RE.test(text)) return false;
    const session = await this.sessions.get(chatId);
    if (session?.state !== FLOW.ORDER_CONFIRM) return false;
    await this.handleOrderCallback(chatId, 'ord:ok', undefined, mainKeyboard);
    return true;
  }

  /** `ord:*` callbacklari. */
  async handleOrderCallback(
    chatId: string,
    data: string,
    messageId: number | undefined,
    mainKeyboard: () => Promise<Record<string, unknown>>,
  ): Promise<void> {
    const session = await this.sessions.get(chatId);
    const draft = session?.payload as OrderDraft | null;
    if (data === 'ord:x') {
      // Bekor qilingan oqimning paneli chatda qolmasin.
      if (messageId) await this.api.deleteMessage(chatId, messageId);
      await this.sessions.clear(chatId);
      await this.api.sendMessage(chatId, CUSTOMER_COPY.cancelled(), {
        replyMarkup: await mainKeyboard(),
      });
      return;
    }
    if (!session || !draft?.companyId || !session.state.startsWith('ord_')) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.flowExpired(), {
        replyMarkup: await mainKeyboard(),
      });
      return;
    }

    if (data.startsWith('ord:m:') && session.state === FLOW.ORDER_MODE) {
      draft.mode =
        data === 'ord:m:on_site'
          ? OrderFulfillmentMode.ON_SITE
          : OrderFulfillmentMode.WORKSHOP;
      await this.askServices(chatId, draft, messageId ?? null);
      return;
    }
    if (data.startsWith('ord:s:') && session.state === FLOW.ORDER_SERVICES) {
      const id = data.slice('ord:s:'.length);
      draft.serviceIds = draft.serviceIds.includes(id)
        ? draft.serviceIds.filter((x) => x !== id)
        : [...draft.serviceIds, id];
      // Matn ham yangilanadi: «Tanlandi: N ta» eskirib qolmasin.
      const services = await this.servicesFor(draft.companyId, draft.mode);
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_SERVICES,
        CUSTOMER_COPY.orderAskServices(draft.serviceIds.length),
        this.servicesKeyboard(services, draft.serviceIds),
        messageId ?? null,
      );
      return;
    }
    if (data === 'ord:sn' && session.state === FLOW.ORDER_SERVICES) {
      await this.askLocation(chatId, draft);
      return;
    }
    if (data.startsWith('ord:w:') && session.state === FLOW.ORDER_WHEN) {
      const when = data.slice('ord:w:'.length);
      draft.when = (['today', 'tomorrow', 'agree'] as const).includes(
        when as BotRequestWhen,
      )
        ? (when as BotRequestWhen)
        : 'agree';
      // Izoh — matn kutiladi va «O'tkazish» pastki klaviaturada: yangi panel.
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_COMMENT,
        CUSTOMER_COPY.orderAskComment(),
        flowTextKeyboard(),
      );
      return;
    }
    if (session.state === FLOW.ORDER_GEO_PICK && data.startsWith('ord:g:')) {
      await this.onGeocodePick(chatId, draft, data, messageId ?? null);
      return;
    }
    if (data === 'ord:p' && session.state === FLOW.ORDER_CONFIRM) {
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_PROMO,
        CUSTOMER_COPY.promoAsk(),
        this.promoKeyboard(),
        messageId ?? null,
      );
      return;
    }
    if (data === 'ord:pb' && session.state === FLOW.ORDER_PROMO) {
      await this.askConfirm(chatId, draft, null, messageId ?? null);
      return;
    }
    if (data === 'ord:pr' && session.state === FLOW.ORDER_CONFIRM) {
      draft.promoCode = null;
      draft.promoLabel = null;
      await this.askConfirm(chatId, draft, null, messageId ?? null);
      return;
    }
    if (data === 'ord:ok' && session.state === FLOW.ORDER_CONFIRM) {
      // Natija oddiy xabar (asosiy menyu bilan) — panel o'z ishini qildi.
      if (messageId) draft.panelId = messageId;
      await this.dropPanel(chatId, draft);
      await this.submit(chatId, draft, mainKeyboard);
    }
  }

  /** Matn → geokod taklifi; topilmasa faqat matn bilan davom. */
  private async offerGeocodeOrContinue(
    chatId: string,
    draft: OrderDraft,
    addressText: string,
  ): Promise<void> {
    draft.addressText = addressText;
    draft.location = null;
    draft.useSavedLocation = false;
    let hits: TelegramGeocodeOption[] = [];
    try {
      hits = telegramGeocodeOptions(await this.geocode.search(addressText));
    } catch (err) {
      this.logger.warn(`Bot geokod: ${String(err)}`);
    }
    if (hits.length === 0) {
      draft.geocodeHits = null;
      // Izoh keyingi qadamning o'zida — alohida xabar emas.
      await this.askWhen(
        chatId,
        draft,
        null,
        CUSTOMER_COPY.orderGeocodeNotFound(),
      );
      return;
    }
    draft.geocodeHits = hits;
    await this.showPanel(
      chatId,
      draft,
      FLOW.ORDER_GEO_PICK,
      CUSTOMER_COPY.orderAskGeocodePick(addressText),
      this.geocodePickKeyboard(hits),
    );
  }

  private geocodePickKeyboard(hits: TelegramGeocodeOption[]) {
    return this.api.inlineKeyboard([
      ...hits.map((h, i) => [
        { text: h.buttonLabel, callback_data: `ord:g:${i}` },
      ]),
      [
        {
          text: CUSTOMER_COPY.orderGeocodeSkipBtn(),
          callback_data: 'ord:g:skip',
        },
      ],
      [
        {
          text: CUSTOMER_COPY.cancelBtn(),
          callback_data: 'ord:x',
          style: 'danger',
        },
      ],
    ]);
  }

  private async onGeocodePick(
    chatId: string,
    draft: OrderDraft,
    data: string,
    editId: number | null,
  ): Promise<void> {
    if (data === 'ord:g:skip') {
      draft.location = null;
      draft.geocodeHits = null;
      await this.askWhen(chatId, draft, editId);
      return;
    }
    const idx = Number(data.slice('ord:g:'.length));
    const hit = draft.geocodeHits?.[idx];
    if (!hit) {
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_GEO_PICK,
        CUSTOMER_COPY.orderAskGeocodePick(draft.addressText ?? '—'),
        this.geocodePickKeyboard(draft.geocodeHits ?? []),
        editId,
      );
      return;
    }
    draft.location = { lat: hit.lat, lng: hit.lng };
    draft.addressText = hit.label;
    draft.geocodeHits = null;
    await this.askWhen(chatId, draft, editId);
  }

  private async onContact(
    chatId: string,
    message: TgMessage,
    draft: OrderDraft,
  ): Promise<boolean> {
    const contact = message.contact;
    // Faqat O'Z kontakti: yozilgan yoki boshqa odamning ulashilgan raqami
    // bilan begona mijoz nomidan buyurtma ochib bo'lmasin.
    if (!contact || !message.from || contact.user_id !== message.from.id) {
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_CONTACT,
        CUSTOMER_COPY.orderContactNotOwn(),
        contactOnlyKeyboard(),
      );
      return true;
    }
    const phone = normalizeUzPhone(contact.phone_number);
    if (!phone) {
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_CONTACT,
        CUSTOMER_COPY.phoneInvalid(),
        contactOnlyKeyboard(),
      );
      return true;
    }
    draft.phone = phone;

    const existing = await this.findByPhone(draft.companyId, phone);
    if (existing) {
      draft.customerId = existing.id;
      draft.name = existing.fullName;
      if (
        await this.rejectIfPending(
          chatId,
          draft.companyId,
          existing.id,
          prospectKeyboard({
            ordering: true,
            works: await this.hasWorks(draft.companyId),
            ai: await this.aiChatOn(draft.companyId),
          }),
        )
      ) {
        return true;
      }
      await this.askMode(chatId, draft);
      return true;
    }

    const suggestion = [message.from.first_name, message.from.last_name]
      .filter(Boolean)
      .join(' ')
      .trim()
      .slice(0, 60);
    await this.askName(chatId, draft, suggestion || null);
    return true;
  }

  private async askName(
    chatId: string,
    draft: OrderDraft,
    suggestion: string | null,
  ): Promise<void> {
    await this.showPanel(
      chatId,
      draft,
      FLOW.ORDER_NAME,
      CUSTOMER_COPY.orderAskName(suggestion),
      {
        keyboard: [
          ...(suggestion ? [[{ text: suggestion }]] : []),
          [{ text: cbtn('CANCEL') }],
        ],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    );
  }

  private async askMode(chatId: string, draft: OrderDraft): Promise<void> {
    const services = await this.servicesFor(draft.companyId, null);
    const workshop = services.some(offersWorkshop);
    const onSite = services.some(offersOnSite);
    if (workshop && onSite) {
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_MODE,
        CUSTOMER_COPY.orderAskMode(),
        this.api.inlineKeyboard([
          [
            {
              text: CUSTOMER_COPY.modeWorkshop(),
              callback_data: 'ord:m:workshop',
            },
          ],
          [
            {
              text: CUSTOMER_COPY.modeOnSite(),
              callback_data: 'ord:m:on_site',
            },
          ],
          [
            {
              text: CUSTOMER_COPY.cancelBtn(),
              callback_data: 'ord:x',
              style: 'danger',
            },
          ],
        ]),
      );
      return;
    }
    draft.mode =
      onSite && !workshop
        ? OrderFulfillmentMode.ON_SITE
        : workshop
          ? OrderFulfillmentMode.WORKSHOP
          : null;
    await this.askServices(chatId, draft);
  }

  private async askServices(
    chatId: string,
    draft: OrderDraft,
    editId: number | null = null,
  ): Promise<void> {
    const services = await this.servicesFor(draft.companyId, draft.mode);
    if (services.length === 0) {
      await this.askLocation(chatId, draft);
      return;
    }
    await this.showPanel(
      chatId,
      draft,
      FLOW.ORDER_SERVICES,
      CUSTOMER_COPY.orderAskServices(draft.serviceIds.length),
      this.servicesKeyboard(services, draft.serviceIds),
      editId,
    );
  }

  private servicesKeyboard(services: Service[], selected: string[]) {
    return this.api.inlineKeyboard([
      ...services.map((s) => [
        {
          text: `${selected.includes(s.id) ? '✅' : '▫️'} ${localizedService(s, getBotLocale()).itemName}`.slice(
            0,
            64,
          ),
          callback_data: `ord:s:${s.id}`,
        },
      ]),
      [
        { text: CUSTOMER_COPY.continueBtn(), callback_data: 'ord:sn' },
        {
          text: CUSTOMER_COPY.cancelBtn(),
          callback_data: 'ord:x',
          style: 'danger',
        },
      ],
    ]);
  }

  private async askLocation(chatId: string, draft: OrderDraft): Promise<void> {
    const customer = draft.customerId
      ? await this.customerRepo.findOne({
          where: { id: draft.customerId },
          select: ['id', 'locationLat', 'locationLng'],
        })
      : null;
    const hasSaved = Boolean(customer?.locationLat && customer?.locationLng);
    // «Manzillarim» (Kabinet bilan BITTA ro'yxat) — har biri tugma.
    const saved = await this.savedButtons(draft);
    // Joylashuv tugmasi faqat pastki klaviaturada ishlaydi — yangi panel.
    await this.showPanel(
      chatId,
      draft,
      FLOW.ORDER_LOCATION,
      CUSTOMER_COPY.orderAskLocation(hasSaved, saved.length),
      orderLocationKeyboard(hasSaved, saved),
    );
  }

  private async savedAddressList(
    draft: OrderDraft,
  ): Promise<CustomerAddressView[]> {
    if (!draft.customerId) return [];
    return this.savedAddresses
      .named(draft.companyId, draft.customerId)
      .catch((): CustomerAddressView[] => []);
  }

  private async savedButtons(draft: OrderDraft) {
    return savedAddressButtons(await this.savedAddressList(draft));
  }

  private async askWhen(
    chatId: string,
    draft: OrderDraft,
    editId: number | null = null,
    /** Oldingi qadam izohi (masalan «xaritadan topilmadi») — shu xabarda. */
    note: string | null = null,
  ): Promise<void> {
    const schedule = await this.scheduleFor(draft.companyId);
    const ask = CUSTOMER_COPY.orderAskWhen(draft.mode ?? null, schedule);
    // Bo'lmaydigan kun taklif qilinmaydi: dam olish kuni yoki ish vaqti
    // tugagach «Bugun» yo'q, ertaga ham dam olish bo'lsa «Ertaga» ham.
    const dayRow = [
      ...(schedule.canToday
        ? [{ text: CUSTOMER_COPY.whenToday(), callback_data: 'ord:w:today' }]
        : []),
      ...(schedule.canTomorrow
        ? [
            {
              text: CUSTOMER_COPY.whenTomorrow(schedule),
              callback_data: 'ord:w:tomorrow',
            },
          ]
        : []),
    ];
    await this.showPanel(
      chatId,
      draft,
      FLOW.ORDER_WHEN,
      note ? `${note}\n\n${ask}` : ask,
      this.api.inlineKeyboard([
        ...(dayRow.length ? [dayRow] : []),
        [{ text: CUSTOMER_COPY.whenAgree(), callback_data: 'ord:w:agree' }],
        [
          {
            text: CUSTOMER_COPY.cancelBtn(),
            callback_data: 'ord:x',
            style: 'danger',
          },
        ],
      ]),
      editId,
    );
  }

  private promoKeyboard() {
    return this.api.inlineKeyboard([
      [{ text: CUSTOMER_COPY.promoSkipBtn(), callback_data: 'ord:pb' }],
    ]);
  }

  /**
   * Kod darhol tekshiriladi: yaroqsiz kod kartaga tushsa, mijoz chegirma
   * kutib qolardi. Xato — o'sha panelda, mijoz qayta yozadi yoki kodsiz
   * davom etadi.
   */
  private async onPromoText(
    chatId: string,
    draft: OrderDraft,
    text: string,
  ): Promise<void> {
    const code = normalizePromoCode(text);
    const check = PROMO_CODE_PATTERN.test(code)
      ? await this.promotions.checkCodeForCustomer(this.customerRepo.manager, {
          companyId: draft.companyId,
          customerId: draft.customerId,
          code,
        })
      : ({ ok: false, reason: 'not_found' } as const);
    if (!check.ok) {
      await this.showPanel(
        chatId,
        draft,
        FLOW.ORDER_PROMO,
        CUSTOMER_COPY.promoAsk(CUSTOMER_COPY.promoRejectedReason(check.reason)),
        this.promoKeyboard(),
      );
      return;
    }
    draft.promoCode = code;
    draft.promoLabel = `${code} — ${CUSTOMER_COPY.promoReward(check.promotion)}`;
    await this.askConfirm(chatId, draft);
  }

  /** Havola bilan kelgan yangi mijozga do'st chegirmasi (kartada aytiladi). */
  private async referralLabel(chatId: string, draft: OrderDraft): Promise<string | null> {
    const program = await pendingFriendProgram(this.customerRepo.manager, {
      companyId: draft.companyId,
      chatId,
      customerId: draft.customerId,
    }).catch(() => null);
    return program ? CUSTOMER_COPY.promoReward(program) : null;
  }

  /** Shu mijozga bot orqali kutilayotgan kanal bonusi (kartada aytiladi). */
  private async botBonusLabel(draft: OrderDraft): Promise<string | null> {
    const bonus = await this.promotions
      .channelBonusFor(this.customerRepo.manager, {
        companyId: draft.companyId,
        customerId: draft.customerId,
        via: 'bot',
      })
      .catch(() => null);
    return bonus ? CUSTOMER_COPY.promoReward(bonus) : null;
  }

  private async askConfirm(
    chatId: string,
    draft: OrderDraft,
    lead: string | null = null,
    editId: number | null = null,
  ): Promise<void> {
    const services = draft.serviceIds.length
      ? await this.serviceRepo.find({
          where: { id: In(draft.serviceIds), companyId: draft.companyId },
          select: ['id', 'name', 'itemName', 'variantName', 'translations', 'unitType', 'addons'],
        })
      : [];
    // Saqlangan joy — manzil matni bilan: yolg'iz «saqlangan manzil» mijozga
    // qaysi manzil ekanini aytmasdi (AI qoralamasida u o'zi tanlanadi).
    const savedAddress =
      draft.useSavedLocation && draft.customerId
        ? (
            await this.customerRepo.findOne({
              where: { id: draft.customerId, companyId: draft.companyId },
              select: ['id', 'address'],
            })
          )?.address?.trim() || null
        : null;
    const location = draft.location
      ? withoutDots(draft.addressText) || L('lokatsiya yuborildi', 'геолокация отправлена')
      : draft.useSavedLocation
        ? savedAddress
          ? L(`${withoutDots(savedAddress)} (saqlangan)`, `${withoutDots(savedAddress)} (сохранённый)`)
          : L('saqlangan manzil', 'сохранённый адрес')
        : withoutDots(draft.addressText);
    await this.showPanel(
      chatId,
      draft,
      FLOW.ORDER_CONFIRM,
      CUSTOMER_COPY.orderSummary({
        name: draft.name ?? '—',
        phone: draft.phone,
        mode: draft.mode
          ? draft.mode === OrderFulfillmentMode.ON_SITE
            ? CUSTOMER_COPY.modeOnSite(false)
            : CUSTOMER_COPY.modeWorkshop(false)
          : null,
        // Qo'shimcha — pul: mijoz «Yuborish» dan oldin narxini ko'rsin.
        services: services.map((s) =>
          [
            localizedService(s, getBotLocale()).itemName,
            ...(requestAddonFields(s.id, s.addons, this.draftAddons(draft)).addons ?? []).map(
              (a) =>
                `${localizedAddonName(a.name, getBotLocale())} (+${formatUnitRate(a.price, a.per === 'piece' ? ServiceUnitType.PIECE : s.unitType)})`,
            ),
          ].join(' + '),
        ),
        location,
        when:
          draft.when === 'today'
            ? CUSTOMER_COPY.whenToday()
            : draft.when === 'tomorrow'
              ? CUSTOMER_COPY.whenTomorrow()
              : CUSTOMER_COPY.whenAgree(),
        whenLabel: CUSTOMER_COPY.whenLabel(draft.mode ?? null),
        comment: draft.comment,
        lead,
        bonus: await this.botBonusLabel(draft),
        promo: draft.promoLabel ?? null,
        referral: await this.referralLabel(chatId, draft),
      }),
      this.api.inlineKeyboard([
        [
          {
            text: CUSTOMER_COPY.sendBtn(),
            callback_data: 'ord:ok',
            style: 'success',
          },
          {
            text: CUSTOMER_COPY.cancelBtn(),
            callback_data: 'ord:x',
            style: 'danger',
          },
        ],
        [
          draft.promoCode
            ? { text: CUSTOMER_COPY.promoRemoveBtn(), callback_data: 'ord:pr' }
            : { text: CUSTOMER_COPY.promoEnterBtn(), callback_data: 'ord:p' },
        ],
      ]),
      editId,
    );
  }

  /** Joyida yuvishda qo'shimcha yo'q — mijoz kartada turini almashtirgan bo'lishi mumkin. */
  private draftAddons(draft: OrderDraft) {
    return draft.mode === OrderFulfillmentMode.ON_SITE ? [] : draft.addons;
  }

  private async submit(
    chatId: string,
    draft: OrderDraft,
    mainKeyboard: () => Promise<Record<string, unknown>>,
  ): Promise<void> {
    const services = draft.serviceIds.length
      ? await this.serviceRepo.find({
          where: { id: In(draft.serviceIds), companyId: draft.companyId },
          select: [
            'id',
            'name',
            'itemName',
            'variantName',
            'addons',
            'pricePerUnit',
            'expressPricePerUnit',
          ],
        })
      : [];
    let location = draft.location;
    if (!location && draft.useSavedLocation && draft.customerId) {
      const saved = await this.customerRepo.findOne({
        where: { id: draft.customerId },
        select: ['id', 'locationLat', 'locationLng'],
      });
      const lat = Number(saved?.locationLat);
      const lng = Number(saved?.locationLng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        location = { lat, lng };
      }
    }
    const runtime = getTelegramBotRuntime();
    const result = await this.requests.submit({
      companyId: draft.companyId,
      chatId,
      customerId: draft.customerId,
      phone: draft.phone,
      fullName: draft.name ?? draft.phone,
      telegramUsername: null,
      fulfillmentMode: draft.mode,
      // Tur faqat tezkor narxi bor xizmatda — Kabinet formasi bilan bir shart.
      orderType:
        draft.express &&
        draft.mode !== OrderFulfillmentMode.ON_SITE &&
        services.some((s) => expressUnitPrice(s) != null)
          ? OrderType.EXPRESS
          : null,
      services: services.map((s) => ({
        id: s.id,
        name: s.name,
        itemName: serviceItemName(s),
        ...requestAddonFields(s.id, s.addons, this.draftAddons(draft)),
      })),
      location,
      addressText: draft.addressText,
      when: draft.when ?? 'agree',
      comment: draft.comment,
      via: draft.fromAi ? 'ai' : 'bot',
      promoCode: draft.promoCode ?? null,
    });
    await this.sessions.clear(chatId);
    if (!result.ok && result.reason === 'blocked') {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.orderingDisabled(null), {
        replyMarkup: await mainKeyboard(),
      });
      return;
    }
    if (!result.ok && result.reason === 'outside_area') {
      await this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.orderOutsideArea(result.phone),
        { replyMarkup: await mainKeyboard() },
      );
      return;
    }
    if (!result.ok && result.reason === 'promo') {
      // Kod qadamida tekshirilgan — bu yerga faqat oraliqda aksiya
      // tugagan bo'lsa keladi. Qoralama tozalangan: qayta boshlaydi.
      await this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.promoRejected(result.promoReason),
        { replyMarkup: await mainKeyboard() },
      );
      return;
    }
    if (!result.ok) {
      await this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.orderAlreadyPending(
          formatBusinessDate(result.since) ?? '—',
        ),
        { replyMarkup: await mainKeyboard() },
      );
      return;
    }
    this.logger.log(
      `Bot so'rovi: company=${draft.companyId} request=${result.requestId} bot=${runtime?.botKey ?? '-'}`,
    );
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.orderSent(await this.scheduleFor(draft.companyId)),
      // Yangi mijoz endi bog'langan — to'liq menyu.
      { replyMarkup: await mainKeyboard() },
    );
  }

  private async rejectIfPending(
    chatId: string,
    companyId: string,
    customerId: string,
    keyboard: Record<string, unknown>,
  ): Promise<boolean> {
    const pending = await this.requests.pendingRequest(companyId, customerId);
    if (!pending) return false;
    await this.sessions.clear(chatId);
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.orderAlreadyPending(
        formatBusinessDate(pending.createdAt) ?? '—',
      ),
      { replyMarkup: keyboard },
    );
    return true;
  }

  private async saveDraft(chatId: string, state: string, draft: OrderDraft) {
    await this.sessions.set(chatId, state, { ...draft });
  }

  /**
   * Qadamni ko'rsatish. `editId` (tugma bosilgan xabar) va inline tugmalar
   * bo'lsa — o'sha xabar JOYIDA o'zgaradi. Aks holda (mijoz yozdi/joy
   * yubordi yoki pastki klaviatura kerak — joylashuv tugmasi faqat u yerda
   * ishlaydi) eski panel O'CHIRILADI va yangisi pastda chiqadi.
   */
  private async showPanel(
    chatId: string,
    draft: OrderDraft,
    state: string,
    text: string,
    markup: Record<string, unknown>,
    editId: number | null = null,
  ): Promise<void> {
    const inline = 'inline_keyboard' in markup;
    if (editId && inline) {
      if (await this.api.editMessageTextOk(chatId, editId, text, markup)) {
        draft.panelId = editId;
        await this.saveDraft(chatId, state, draft);
        return;
      }
    }
    await this.dropPanel(chatId, draft);
    draft.panelId = await this.api.sendMessageId(chatId, text, markup);
    await this.saveDraft(chatId, state, draft);
  }

  /**
   * Pastki klaviaturadagi «Bekor qilish» / `/bekor` — oqim paneli chatda
   * qolmasin (inline «Bekor qilish» o'zi o'chiradi).
   */
  async dropFlowPanel(chatId: string): Promise<void> {
    const session = await this.sessions.get(chatId);
    if (!session?.state.startsWith('ord_')) return;
    await this.dropPanel(chatId, session.payload as OrderDraft | null);
  }

  /** Eskirgan qadam xabarini olib tashlash (oqim tugaganda yoki yangisi oldidan). */
  private async dropPanel(
    chatId: string,
    draft: OrderDraft | null,
  ): Promise<void> {
    if (draft?.panelId) {
      await this.api.deleteMessage(chatId, draft.panelId);
      draft.panelId = null;
    }
  }

  private servicesFor(companyId: string, mode: OrderFulfillmentMode | null) {
    return this.serviceRepo
      .find({
        where: { companyId, isActive: true },
        select: ['id', 'name', 'fulfillmentScope', 'itemName', 'variantName', 'translations'],
        order: { name: 'ASC' },
      })
      .then((list) =>
        mode === OrderFulfillmentMode.ON_SITE
          ? list.filter(offersOnSite)
          : mode === OrderFulfillmentMode.WORKSHOP
            ? list.filter(offersWorkshop)
            : list,
      );
  }

  private async findByPhone(
    companyId: string,
    phone: string,
  ): Promise<Customer | null> {
    const local = uzPhoneLocalDigits(phone);
    if (!local) return null;
    return this.customerRepo
      .createQueryBuilder('c')
      .where('c.companyId = :companyId', { companyId })
      .andWhere(
        `RIGHT(regexp_replace(COALESCE("c"."phone_number", ''), '\\D', '', 'g'), 9) = :local`,
        { local },
      )
      .getOne();
  }

  // ─── Yuborilgan so'rov ───────────────────────────────────────────────

  /** Ochiq so'rov bo'lsa kartasini yuboradi; `true` — karta chiqdi. */
  async sendPendingRequest(
    chatId: string,
    customer: Customer,
  ): Promise<boolean> {
    const pending = await this.requests.pendingRequest(
      customer.companyId,
      customer.id,
    );
    if (!pending) return false;
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.myRequest(formatBusinessDate(pending.createdAt) ?? '—'),
      {
        replyMarkup: this.api.inlineKeyboard([
          [
            {
              text: CUSTOMER_COPY.cancelRequestBtn(),
              callback_data: `req_x:${pending.id}`,
              style: 'danger',
            },
          ],
        ]),
      },
    );
    return true;
  }

  async handleRequestCancel(
    chatId: string,
    followUpId: string,
    customer: Customer | null,
    mainKeyboard: () => Promise<Record<string, unknown>>,
  ): Promise<void> {
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const ok = await this.requests.cancelByCustomer(
      customer.companyId,
      customer.id,
      followUpId,
    );
    await this.api.sendMessage(
      chatId,
      ok ? CUSTOMER_COPY.requestCancelled() : CUSTOMER_COPY.requestNotFound(),
      { replyMarkup: await mainKeyboard() },
    );
    // Sabab — bekor qilingandan KEYIN va ixtiyoriy («O'tkazish» bor): so'rov
    // allaqachon bekor. Majburiy savol mijozni chatdan haydab, so'rov ochiq
    // qolib ketardi.
    if (ok) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.cancelReasonAsk(), {
        replyMarkup: requestCancelReasonKeyboard(followUpId),
      });
    }
  }

  /** Bekor qilish sababi tugmasi (`rcx:<requestId>:<sabab|skip>`). */
  async handleRequestCancelReason(
    chatId: string,
    messageId: number | null,
    data: string,
    customer: Customer | null,
  ): Promise<void> {
    const parsed = parseRequestCancelReason(data);
    if (!parsed || !customer) return;
    if (parsed.reason !== 'skip' && isCustomerCancelReason(parsed.reason)) {
      await this.requests.setCancelReason(
        customer.companyId,
        customer.id,
        parsed.requestId,
        parsed.reason,
      );
    }
    // Savol xabari joyida yopiladi — tugmalar qayta bosilmasin.
    const text =
      parsed.reason === 'skip'
        ? CUSTOMER_COPY.requestCancelled()
        : CUSTOMER_COPY.cancelReasonThanks();
    if (messageId) await this.api.editMessageText(chatId, messageId, text);
    else if (parsed.reason !== 'skip') await this.api.sendMessage(chatId, text);
  }

  // ─── Baho ────────────────────────────────────────────────────────────

  async handleRateCallback(
    chatId: string,
    data: string,
    customer: Customer | null,
  ): Promise<void> {
    const parsed = parseRateCallback(data);
    if (!parsed || !customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const result = await this.rating.rate(
      customer.id,
      parsed.orderId,
      parsed.stars,
    );
    if (result === 'already') {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateAlready());
      return;
    }
    if (result === 'not_found') {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateNotFound());
      return;
    }
    if (result === 'ask_comment') {
      await this.sessions.set(chatId, FLOW.RATE_COMMENT, {
        orderId: parsed.orderId,
        customerId: customer.id,
      });
      // Sabab — tayyor TUGMALAR (2026-11-21): erkin izohni ko'pchilik
      // yozmasdi. Yozib yuborsa ham qabul qilinadi (sessiya — izoh). Oxirgi
      // qator «O'tkazib yuborish»: hodisa izoh/sababdan KEYIN yoziladi,
      // usiz baho rahbarga yetmay qolardi.
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateAskReason(), {
        replyMarkup: (() => {
          const kb = ratingReasonKeyboard(parsed.orderId, RATING_REASONS);
          kb.inline_keyboard.push([
            {
              text: cbtn('SKIP'),
              callback_data: `${RATE_REASON_CALLBACK_PREFIX}${parsed.orderId}:skip`,
            },
          ]);
          return kb;
        })(),
      });
      return;
    }
    // Yuqori baho: izoh IXTIYORIY — xabar ostida tugma (maqtov va taklif
    // ham kerak; ilgari izoh faqat past bahoda so'ralardi).
    await this.api.sendMessage(chatId, CUSTOMER_COPY.rateThanks(), {
      replyMarkup: this.api.inlineKeyboard([
        [
          {
            text: CUSTOMER_COPY.rateCommentBtn(),
            callback_data: `${RATE_COMMENT_CALLBACK_PREFIX}${parsed.orderId}`,
          },
        ],
      ]),
    });
    await this.maybeAskPromoSms(chatId, customer);
  }

  /**
   * Aksiya SMS'i roziligi — yuqori bahodan keyin (mijoz eng mamnun payt),
   * BIR MARTA va faqat SMS yoqilgan korxonada (`claimPromoSmsQuestion`).
   * Savol xatosi baho oqimini to'xtatmaydi.
   */
  private async maybeAskPromoSms(chatId: string, customer: Customer): Promise<void> {
    try {
      if (!(await this.profile.claimPromoSmsQuestion(customer.companyId, customer.id))) return;
      await this.api.sendMessage(chatId, CUSTOMER_COPY.promoSmsAsk(), {
        replyMarkup: this.api.inlineKeyboard([
          [
            { text: CUSTOMER_COPY.promoSmsYesBtn(), callback_data: `${PROMO_SMS_CALLBACK_PREFIX}y`, style: 'success' },
            { text: CUSTOMER_COPY.promoSmsNoBtn(), callback_data: `${PROMO_SMS_CALLBACK_PREFIX}n` },
          ],
        ]),
      });
    } catch (err) {
      this.logger.warn(`Aksiya SMS savoli: ${String(err)}`);
    }
  }

  /** `psc:y` / `psc:n` — javob; «Yo'q» ham javob (qayta so'ralmaydi). */
  async handlePromoSmsCallback(
    chatId: string,
    messageId: number | null,
    data: string,
    customer: Customer | null,
  ): Promise<void> {
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const yes = data === `${PROMO_SMS_CALLBACK_PREFIX}y`;
    if (yes) await this.profile.setPromoSmsConsent(customer.companyId, customer.id, true, 'bot');
    // Tugmalar olib tashlanadi — ikkinchi bosish bo'lmasin.
    if (messageId != null) await this.api.editMessageReplyMarkup(chatId, messageId, { inline_keyboard: [] }).catch(() => undefined);
    await this.api.sendMessage(chatId, yes ? CUSTOMER_COPY.promoSmsYes() : CUSTOMER_COPY.promoSmsNo());
  }

  /** Past baho sababi tugmasi (`rrs:<orderId>:<sabab|skip>`). */
  async handleRateReasonCallback(
    chatId: string,
    data: string,
    customer: Customer | null,
  ): Promise<void> {
    const parsed = parseRateReasonCallback(data);
    if (!parsed || !customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    if (parsed.reason === 'skip') {
      await this.finishRating(chatId, customer.id, parsed.orderId, null);
      return;
    }
    if (!isRatingReason(parsed.reason)) return;
    await this.ensureComplaintStarted(chatId, customer.id, parsed.orderId);
    const ok = await this.rating.setReason(
      customer.id,
      parsed.orderId,
      parsed.reason,
    );
    if (!ok) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateCommentThanks());
      return;
    }
    await this.sessions.set(chatId, FLOW.RATE_COMMENT, {
      orderId: parsed.orderId,
      customerId: customer.id,
      reason: parsed.reason,
      complaint: false,
    });
    // Bir nechta buyum bo'lsa — avval «qaysi buyumda?»: ayb faqat o'sha
    // buyumni yuvgan/qadoqlaganga yoziladi (shikoyat shundan oladi).
    const items = await this.liveItemNames(parsed.orderId);
    if (items.length > 1) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateAskItem(), {
        replyMarkup: rateItemKeyboard(
          parsed.orderId,
          items.map((i) => i.name),
        ),
      });
      return;
    }
    await this.askRatingComment(chatId, parsed.reason);
  }

  /** «Shikoyat qilish» yo'li: mijoz birinchi sababni tanlaganda baho 1 ga. */
  private async ensureComplaintStarted(
    chatId: string,
    customerId: string,
    orderId: string,
  ) {
    const session = await this.sessions.get(chatId);
    if (
      session?.payload?.complaint !== true ||
      session.payload.orderId !== orderId
    )
      return;
    await this.rating.startComplaint(customerId, orderId);
  }

  /** «Boshqa» — izoh asosiy; aniq sababda izoh ixtiyoriy. */
  private async askRatingComment(chatId: string, reason: string | null) {
    await this.api.sendMessage(
      chatId,
      reason === 'other'
        ? CUSTOMER_COPY.rateAskComment()
        : CUSTOMER_COPY.rateAskReasonComment(),
      { replyMarkup: skipOnlyKeyboard() },
    );
  }

  /** Buyurtmaning tirik buyumlari (tartib — `short_id`), tugma matni bilan. */
  private async liveItemNames(orderId: string) {
    const rows: { id: string; short_id: string; name: string | null }[] =
      await this.orderRepo.query(
        `SELECT i.id, i.short_id, s.name FROM order_items i
           LEFT JOIN services s ON s.id = i.service_id
          WHERE i.order_id = $1 AND i.item_status NOT IN ('cancelled', 'lost')
          ORDER BY i.short_id`,
        [orderId],
      );
    return rows.map((r) => ({
      id: r.id,
      name: `${(r.name ?? L('Buyum', 'Изделие')).replace(/\s+yuvish$/i, '')} № ${r.short_id}`,
    }));
  }

  /** «Qaysi buyumda?» tugmasi (`rit:<orderId>:<n|all>`). */
  async handleRateItemCallback(
    chatId: string,
    data: string,
    customer: Customer | null,
  ): Promise<void> {
    const parsed = parseRateItemCallback(data);
    if (!parsed || !customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const session = await this.sessions.get(chatId);
    if (
      session?.state !== FLOW.RATE_COMMENT ||
      session.payload?.orderId !== parsed.orderId
    ) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateCommentThanks());
      return;
    }
    if (parsed.pick !== 'all') {
      const item = (await this.liveItemNames(parsed.orderId))[parsed.pick - 1];
      if (item)
        await this.rating.setItems(customer.id, parsed.orderId, [item.id]);
    }
    const reason =
      typeof session.payload?.reason === 'string'
        ? session.payload.reason
        : null;
    await this.askRatingComment(chatId, reason);
  }

  /**
   * «⚠️ Shikoyat qilish» — baho qo'ygandan keyin ham (`cmp:<orderId>`):
   * «Shikoyatim bor» bilan bir yo'l — sabab, buyum, izoh.
   */
  async handleComplaintCallback(
    chatId: string,
    data: string,
    customer: Customer | null,
  ): Promise<void> {
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const orderId = data.slice(COMPLAINT_CALLBACK_PREFIX.length);
    if (!(await this.rating.canComplain(customer.id, orderId))) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateNotFound());
      return;
    }
    // Baho hali O'ZGARMAYDI — mijoz sabab yoki izoh yuborgandagina
    // (`ensureComplaintStarted`): bir bosish 5 ⭐ ni 1 ⭐ qilib qo'ymasin.
    await this.sessions.set(chatId, FLOW.RATE_COMMENT, {
      orderId,
      customerId: customer.id,
      complaint: true,
    });
    const kb = ratingReasonKeyboard(orderId, RATING_REASONS);
    kb.inline_keyboard.push([
      {
        text: cbtn('SKIP'),
        callback_data: `${RATE_REASON_CALLBACK_PREFIX}${orderId}:skip`,
      },
    ]);
    await this.api.sendMessage(chatId, CUSTOMER_COPY.rateAskReason(), {
      replyMarkup: kb,
    });
  }

  /** «✍️ Izoh qoldirish» — baholangan, hali izohsiz buyurtmaga. */
  async handleRateCommentCallback(
    chatId: string,
    data: string,
    customer: Customer | null,
  ): Promise<void> {
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const orderId = data.slice(RATE_COMMENT_CALLBACK_PREFIX.length);
    const order = await this.orderRepo.findOne({
      where: { id: orderId, customerId: customer.id },
      select: ['id', 'customerRating', 'customerRatingComment'],
    });
    if (!order?.customerRating) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateNotFound());
      return;
    }
    if (order.customerRatingComment) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.rateCommentThanks());
      return;
    }
    await this.sessions.set(chatId, FLOW.RATE_COMMENT, {
      orderId,
      customerId: customer.id,
    });
    await this.api.sendMessage(chatId, CUSTOMER_COPY.rateAskOptionalComment(), {
      replyMarkup: skipOnlyKeyboard(),
    });
  }

  private async handleRateComment(
    chatId: string,
    message: TgMessage,
    payload: Record<string, unknown> | null,
  ): Promise<boolean> {
    const orderId = typeof payload?.orderId === 'string' ? payload.orderId : '';
    const customerId =
      typeof payload?.customerId === 'string' ? payload.customerId : '';
    const text = message.text?.trim() ?? '';
    if (!orderId || !customerId || (!text && !message.text)) return false;
    const skip = matchCustomerButton(text) === 'SKIP';
    if (!skip && text.startsWith('/')) return false;
    await this.finishRating(chatId, customerId, orderId, skip ? null : text);
    return true;
  }

  /** Izoh (yoki o'tkazish) bilan bahoni yakunlash va rahmat. */
  private async finishRating(
    chatId: string,
    customerId: string,
    orderId: string,
    text: string | null,
  ): Promise<void> {
    const session = await this.sessions.get(chatId);
    if (
      session?.payload?.complaint === true &&
      session.payload.orderId === orderId
    ) {
      // «Shikoyat qilish» — hech narsa yozmasdan o'tkazdi: baho o'zgarmaydi.
      if (!text?.trim()) {
        await this.sessions.clear(chatId);
        await this.api.sendMessage(chatId, CUSTOMER_COPY.complaintCancelled());
        return;
      }
      await this.rating.startComplaint(customerId, orderId);
    }
    await this.rating.comment(customerId, orderId, text);
    await this.sessions.clear(chatId);
    await this.api.sendMessage(chatId, CUSTOMER_COPY.rateCommentThanks(), {
      replyMarkup: await (async () => {
        const companyId = await this.companyOfCustomer(customerId);
        return customerKeyboard({
          ordering: (await this.settingsFor(companyId)).ordering,
          works: await this.hasWorks(companyId),
          ai: await this.aiChatOn(companyId),
        });
      })(),
    });
  }

  private async companyOfCustomer(customerId: string): Promise<string | null> {
    const c = await this.customerRepo.findOne({
      where: { id: customerId },
      select: ['id', 'companyId'],
    });
    return c?.companyId ?? null;
  }

  // ─── To'lov ──────────────────────────────────────────────────────────

  /**
   * «Hisobim» ostidagi to'lov tugmalari: faqat summasi YAKUNIY buyurtmalar
   * (`PAYABLE_STATUSES`) va faqat onlayn Click sozlangan korxonada.
   */
  async payButtons(customer: Customer) {
    if (!(await this.onlinePay.isCheckoutReady(customer.companyId)))
      return [];
    const orders = await this.orderRepo
      .createQueryBuilder('o')
      .select([
        'o.id',
        'o.orderNumber',
        'o.totalAmount',
        'o.paidAmount',
        'o.waivedAmount',
        'o.status',
      ])
      .where('o.companyId = :companyId', { companyId: customer.companyId })
      .andWhere('o.customerId = :customerId', { customerId: customer.id })
      .andWhere('o.status IN (:...statuses)', { statuses: PAYABLE_STATUSES })
      .andWhere(
        `(o.total_amount - o.paid_amount - o.waived_amount - ${PENDING_WAIVER_SUM_SQL}) > 0.5`,
      )
      .orderBy('o.orderNumber', 'ASC')
      .take(MAX_PAY_BUTTONS)
      .getMany();
    const views = await withPendingWaivers(this.orderRepo.manager, orders);
    return views.map((o) => [
      {
        // Qisqa: «💳 № 12: 150 000 so'm» — uzun matn tugmada kesilardi.
        text: `💳 № ${o.orderNumber}: ${formatSom(
          orderRemaining({
            total: Number(o.totalAmount) || 0,
            paid: Number(o.paidAmount) || 0,
            waived: Number(o.waivedAmount) || 0,
          }),
        )}`.slice(0, 64),
        callback_data: `pay:${o.id}`,
      },
    ]);
  }

  async handlePayCallback(
    chatId: string,
    data: string,
    customer: Customer | null,
  ): Promise<void> {
    await this.sendPayLink(chatId, data.slice('pay:'.length), customer);
  }

  /**
   * Botdagi BARCHA to'lov tugmalari shu yerdan o'tadi: «Hisobim → To'lash»
   * (`pay:`) ham, xodim yuborgan so'rov (`cpay:`) ham. Buyurtmada BITTA
   * to'lov so'rovi bor va mijoz uni AYNAN oladi:
   * - mijoz Click'da hozir to'layapti (Prepare) — «to'lov jarayonda»;
   * - ochiq havola bor — o'sha, xodim belgilagan summa bilan (o'zgarmaydi,
   *   qoida `createOrderClickCheckout` da qulf ostida);
   * - havola yo'q va summa yakuniy — butun qoldiqqa yangisi;
   * - aks holda (masalan avans so'rovi bekor qilingan) — «amalda emas».
   * Ilgari ikki tugma ikki xil ishlardi: «To'lash» haydovchining havolasini
   * butun qoldiqqa qayta yozardi, `cpay:` esa amaldagisini berardi.
   *
   * Mini App'ning «To'lash» i ham SHU qarorni chaqiradi — uchinchi tugma
   * uchinchi qoida bo'lib qolmasin. `fullBalance` — mijozning ATAYLAB
   * «Hammasini to'lash» tanlovi.
   */
  async resolvePayLink(
    customer: Customer,
    orderId: string,
    opts: { fullBalance?: boolean; returnUrl: string | null },
  ): Promise<PayLinkDecision> {
    const order = await this.orderRepo.findOne({
      where: {
        id: orderId,
        customerId: customer.id,
        companyId: customer.companyId,
      },
    });
    if (!order) return { kind: 'unavailable' };
    // Qoldiq server bilan BIR XIL — kutilayotgan kechish ham ayiriladi.
    const view = await withPendingWaiver(this.orderRepo.manager, order);
    const remaining = orderRemaining({
      total: Number(view.totalAmount) || 0,
      paid: Number(view.paidAmount) || 0,
      waived: Number(view.waivedAmount) || 0,
    });
    const pending = await this.orderRepo.manager.find(Payment, {
      where: {
        orderId: order.id,
        companyId: customer.companyId,
        status: PaymentStatus.PENDING,
        externalProvider: In([...ONLINE_PAY_PROVIDERS]),
      },
    });
    const inProgress = pending.find((p) => p.externalPrepareId != null);
    if (inProgress) {
      return { kind: 'in_progress', amount: Number(inProgress.amount) || 0 };
    }
    const hasOpen = pending.length > 0;
    if (!hasOpen && !PAYABLE_STATUSES.includes(order.status)) {
      const paid = Number(order.totalAmount) > 0.5 && remaining <= 0.5;
      return { kind: 'gone', paid };
    }

    try {
      const checkout = await TenantContext.run(
        { companyId: customer.companyId, userId: '', role: 'customer' },
        () =>
          this.payments.createOrderClickCheckout(order.id, {}, null, {
            returnUrl: opts.returnUrl,
            customerFullBalance: opts.fullBalance === true,
          }),
      );
      return {
        kind: 'link',
        orderId: order.id,
        url: checkout.paymentUrl,
        amount: Number(checkout.amount) || 0,
        remaining,
        provider: checkout.provider,
      };
    } catch (err) {
      if (!(err instanceof HttpException)) throw err;
      this.logger.warn(`Click checkout rad etildi: ${err.message}`);
      return { kind: 'unavailable' };
    }
  }

  async sendPayLink(
    chatId: string,
    orderId: string,
    customer: Customer | null,
    opts: { fullBalance?: boolean } = {},
  ): Promise<void> {
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const runtime = getTelegramBotRuntime();
    const returnUrl = runtime?.botUsername
      ? `https://t.me/${runtime.botUsername.replace(/^@/, '')}`
      : null;
    const d = await this.resolvePayLink(customer, orderId, {
      fullBalance: opts.fullBalance,
      returnUrl,
    });
    if (d.kind === 'unavailable') {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.payUnavailable());
      return;
    }
    if (d.kind === 'in_progress') {
      await this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.payInProgress(formatSom(d.amount)),
      );
      return;
    }
    if (d.kind === 'gone') {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.payRequestGone(d.paid));
      return;
    }
    // Xodim qismini kelishgan (qolgani naqd) — ikki yo'l: kelishilgan
    // summa yoki «Hammasini to'lash» (`payall:`), u havolani butun
    // qoldiqqa almashtiradi. Hammasi bitta havola: to'lansa qolgan qism
    // keyingi «To'lash» da yana taklif qilinadi.
    const partial = d.amount + 0.5 < d.remaining;
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.payLink(
        formatSom(d.amount),
        partial ? formatSom(d.remaining) : null,
        d.provider,
      ),
      {
        replyMarkup: this.api.inlineKeyboard([
          [
            {
              text: partial
                ? CUSTOMER_COPY.payPartBtn(formatSom(d.amount))
                : CUSTOMER_COPY.payOpen(d.provider),
              url: d.url,
              style: 'success',
            },
          ],
          ...(partial
            ? [
                [
                  {
                    text: CUSTOMER_COPY.payAllBtn(formatSom(d.remaining)),
                    callback_data: `${PAY_ALL_CALLBACK_PREFIX}${d.orderId}`,
                  },
                ],
              ]
            : []),
        ]),
      },
    );
  }
}

/**
 * Xarita servisi matni uzun: «62, Uzar ko'chasi, …, Toshkent, 100000,
 * O'zbekiston». Mijozga ko'rsatiladigan manzil — indeks va mamlakatsiz,
 * ko'pi bilan 4 qism (Kabinetdagi manzil tanlash bilan bir uzunlikda).
 */
export function shortGeoAddress(display: string | null | undefined): string | null {
  const parts = (display ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^\d{5,6}$/.test(p) && !/^(o[‘'’`ʻ]?zbekiston|uzbekistan|узбекистан|ўзбекистон)$/i.test(p));
  return parts.length ? parts.slice(0, 4).join(', ').slice(0, 300) : null;
}
