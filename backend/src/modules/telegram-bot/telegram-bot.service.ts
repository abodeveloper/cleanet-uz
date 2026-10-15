import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, In, Not, Repository } from 'typeorm';
import { OrderLifecycleStatus, UserRole } from '../../common/enums';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  CustomerLocationSource,
  CustomerLocationUpdate,
} from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { TelegramApiService } from './telegram-api.service';
import { TelegramLinkService } from './telegram-link.service';
import { TelegramOnSiteTasksService } from './telegram-onsite-tasks.service';
import { TelegramSessionService } from './telegram-session.service';
import { COPY, BTN, muted } from './telegram-copy';
import {
  getTelegramBotRuntime,
  isCompanyBotRuntime,
} from './telegram-bot-context';
import {
  customerFacingStatus,
  formatBusinessDate,
  formatCustomerOrderButton,
  formatCustomerOrderDetail,
  formatOrderListLine,
  statusLabel,
} from './telegram-order-format';
import { STAFF_LOCATION_ROLES, staffBotCaps } from './telegram-role';
import {
  CUSTOMER_BOT_COMMANDS,
  CUSTOMER_COPY,
  ContactBits,
  contactOnlyKeyboard,
  customerKeyboard,
  matchCustomerButton,
  prospectKeyboard,
  RATE_CALLBACK_PREFIX,
  languageInlineRows,
} from './telegram-customer-copy';
import {
  isFlowState,
  TelegramCustomerFlowService,
} from './telegram-customer-flow.service';
import {
  BotLocale,
  getBotLocale,
  L,
  localeFromTelegram,
  withBotLocale,
} from './telegram-locale';
import { isWithinCustomerHours } from '../../common/settings/customer-bot';
import {
  CompanyContact,
  companyMapUrl,
  formatCompanyContact,
  formatCustomerAccount,
  formatServiceCatalog,
} from './telegram-customer-format';
import {
  companyBotDeepLink,
  companyHasCustomerBot,
} from '../companies/company-telegram.util';
import {
  normalizeUzPhone,
  uzPhoneLocalDigits,
  TgCallbackQuery,
  TgMessage,
  TgUpdate,
} from './telegram.types';

const SESSION = {
  AWAIT_CUSTOMER_CONTACT: 'await_customer_contact',
  AWAIT_COMPANY_PICK: 'await_company_pick',
  AWAIT_STAFF_LOCATION: 'await_staff_location',
  AWAIT_STAFF_CUSTOMER: 'await_staff_customer',
  AWAIT_STAFF_CUSTOMER_PICK: 'await_staff_customer_pick',
  AWAIT_ORDER_STATUS: 'await_order_status',
  AWAIT_MIJOZ_QUERY: 'await_mijoz_query',
} as const;

@Injectable()
export class TelegramBotService {
  private readonly logger = new Logger(TelegramBotService.name);

  constructor(
    private readonly api: TelegramApiService,
    private readonly sessions: TelegramSessionService,
    private readonly links: TelegramLinkService,
    private readonly onSiteTasks: TelegramOnSiteTasksService,
    private readonly flow: TelegramCustomerFlowService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(CustomerLocationUpdate)
    private readonly locationAuditRepo: Repository<CustomerLocationUpdate>,
  ) {}

  async handleUpdate(update: TgUpdate): Promise<void> {
    try {
      const from =
        update.callback_query?.from ??
        update.message?.from ??
        update.edited_message?.from;
      const chat = String(
        update.callback_query?.message?.chat.id ??
          update.callback_query?.from.id ??
          update.message?.chat.id ??
          update.edited_message?.chat.id ??
          '',
      );
      const locale = chat
        ? await this.resolveLocale(chat, from?.language_code)
        : 'uz';
      await withBotLocale(locale, async () => {
        if (update.callback_query) {
          await this.handleCallback(update.callback_query);
          return;
        }
        const message = update.message ?? update.edited_message;
        if (message) {
          await this.handleMessage(message);
        }
      });
    } catch (err) {
      this.logger.error(`Update xatosi: ${String(err)}`);
      const chatId = String(
        update.callback_query?.message?.chat.id ??
          update.callback_query?.from.id ??
          update.message?.chat.id ??
          update.edited_message?.chat.id ??
          '',
      );
      if (chatId) {
        try {
          await this.api.sendMessage(
            chatId,
            'Xatolik yuz berdi. Iltimos, /start ni qayta bosing.\nПроизошла ошибка. Нажмите /start ещё раз.',
          );
        } catch {
          /* ignore */
        }
      }
    }
  }

  /**
   * Chat tili: avval tanlangani; tanlanmagan bo'lsa — Telegram ilovasining
   * tili. Xodim (platforma botida) doim o'zbekcha: xodim matni tarjima
   * qilinmagan va yarim ruscha ekran chalkashtirardi.
   */
  private async resolveLocale(
    chatId: string,
    languageCode?: string,
  ): Promise<BotLocale> {
    const stored = await this.flow.storedLocale(chatId);
    if (stored) return stored;
    if (!isCompanyBotRuntime() && (await this.findStaff(chatId))) return 'uz';
    return localeFromTelegram(languageCode);
  }

  /** BotFather menyusiga buyruqlarni yozadi. */
  async syncBotCommands(): Promise<boolean> {
    if (isCompanyBotRuntime()) {
      const uz = await this.api.setMyCommands(CUSTOMER_BOT_COMMANDS.uz);
      // Ruscha Telegram'da menyu ruscha ko'rinadi (buyruqning o'zi bir xil).
      await this.api.setMyCommands(CUSTOMER_BOT_COMMANDS.ru, undefined, 'ru');
      return uz;
    }
    return this.api.setMyCommands([
      { command: 'start', description: 'Botni boshlash / bog‘lash' },
      { command: 'yordam', description: 'Yordam va buyruqlar' },
      { command: 'buyurtmalar', description: 'Buyurtmalarim va so‘rovim (mijoz)' },
      { command: 'hisob', description: 'Qarz va to‘lov (mijoz)' },
      { command: 'narxlar', description: 'Xizmatlar va narxlar (mijoz)' },
      { command: 'buyurtma_berish', description: 'Buyurtma berish (mijoz)' },
      { command: 'til', description: 'Til · Язык (mijoz)' },
      { command: 'status', description: 'Buyurtma holati (xodim)' },
      { command: 'mijoz', description: 'Mijoz qidirish (xodim)' },
      { command: 'navbat', description: 'Joyida ochiq navbat (yuvuvchi)' },
      { command: 'vazifalar', description: 'Joyida mening vazifalarim' },
      { command: 'bekor', description: 'Joriy amalni bekor qilish' },
    ]);
  }

  private async handleMessage(message: TgMessage): Promise<void> {
    const chatId = String(message.chat.id);
    const text = message.text?.trim() ?? '';
    const tgUsername = message.from?.username ?? null;

    if (tgUsername) {
      await this.refreshLinkedUsername(chatId, tgUsername);
    }

    // Mijoz tugmalari ikkala tilda taniladi (`matchCustomerButton`).
    const button = matchCustomerButton(text);

    if (text.startsWith('/start')) {
      await this.handleStart(chatId, text, tgUsername);
      return;
    }
    if (text === '/til' || text === '/language' || button === 'LANGUAGE') {
      await this.flow.sendLanguagePicker(chatId);
      return;
    }
    if (
      text === '/yordam' ||
      text === '/help' ||
      text === `📖 ${BTN.HELP}` ||
      button === 'HELP'
    ) {
      await this.sendHelp(chatId);
      return;
    }
    if (
      text === '/bekor' ||
      text === `↩️ ${BTN.CANCEL}` ||
      button === 'CANCEL'
    ) {
      // Baho izohi kutilayotgan bo'lsa — bekor qilish «izohsiz» degani:
      // baho rahbarga baribir yetsin.
      await this.flow.finishPendingRating(chatId);
      await this.sessions.clear(chatId);
      const staff = await this.findStaff(chatId);
      await this.api.sendMessage(chatId, CUSTOMER_COPY.cancelled(), {
        replyMarkup: staff
          ? this.staffKeyboard(staff)
          : await this.customerKeyboardFor(chatId),
      });
      return;
    }

    // Buyurtma so'rovi / baho izohi oqimi: menyu tugmasi bo'lmagan har
    // qanday xabar (kontakt, lokatsiya, matn) avval oqimga.
    const flowSession = await this.sessions.get(chatId);
    if (
      flowSession &&
      isFlowState(flowSession.state) &&
      (!button || button === 'SKIP' || button === 'SAVED_LOCATION')
    ) {
      const handled = await this.flow.handleMessage(
        chatId,
        message,
        flowSession.state,
        flowSession.payload,
      );
      if (handled) return;
    }

    if (text === '/buyurtma_berish' || button === 'ORDER') {
      await this.flow.startOrder(chatId, {
        companyId: await this.companyIdForChat(chatId),
        customer: await this.findLinkedCustomer(chatId),
        keyboard: await this.customerKeyboardFor(chatId),
      });
      return;
    }
    if (
      text.startsWith('/status') ||
      text === `📦 ${BTN.STATUS}`
    ) {
      await this.handleStatusCommand(chatId, text);
      return;
    }
    if (text.startsWith('/buyurtma') || button === 'MY_ORDERS') {
      await this.handleCustomerOrdersCommand(chatId, text);
      return;
    }
    if (button === 'CONTACT' || text === '/aloqa') {
      await this.sendCompanyContact(chatId);
      return;
    }
    if (button === 'PRICES' || text === '/narxlar') {
      await this.sendServiceCatalog(chatId);
      return;
    }
    if (button === 'ACCOUNT' || text === '/hisob') {
      await this.sendCustomerAccount(chatId);
      return;
    }
    if (text.startsWith('/mijoz') || text === `🔎 ${BTN.SEARCH}`) {
      await this.handleStaffCustomerSearchCommand(chatId, text);
      return;
    }
    if (text === `📍 ${BTN.STAFF_LOCATION}`) {
      await this.handleStaffLocationStart(chatId);
      return;
    }
    if (
      text === '/navbat' ||
      text === `📋 ${BTN.ON_SITE_POOL}`
    ) {
      await this.handleOnSitePool(chatId);
      return;
    }
    if (
      text === '/vazifalar' ||
      text === `🧺 ${BTN.ON_SITE_MY_TASKS}`
    ) {
      await this.handleOnSiteMyTasks(chatId);
      return;
    }

    if (message.contact) {
      await this.handleContact(chatId, message.contact.phone_number, {
        username: tgUsername,
        linkedPhone: message.contact.phone_number,
        // O'z raqami (boshqa odamning kontakti emas) — shundagina bazada
        // yo'q odamni darhol buyurtma oqimiga o'tkazamiz.
        ownContact:
          !!message.from && message.contact.user_id === message.from.id,
        suggestedName: [message.from?.first_name, message.from?.last_name]
          .filter(Boolean)
          .join(' ')
          .trim(),
      });
      return;
    }

    if (message.location) {
      await this.handleLocation(
        chatId,
        message.location.latitude,
        message.location.longitude,
      );
      return;
    }

    const session = await this.sessions.get(chatId);
    if (session?.state === SESSION.AWAIT_CUSTOMER_CONTACT && text) {
      await this.handleContact(chatId, text, {
        username: tgUsername,
        linkedPhone: text,
      });
      return;
    }
    if (session?.state === SESSION.AWAIT_STAFF_CUSTOMER && text) {
      await this.searchAndOfferCustomers(chatId, text, session.payload);
      return;
    }
    if (session?.state === SESSION.AWAIT_ORDER_STATUS && text) {
      await this.replyOrderStatus(chatId, text);
      return;
    }
    if (session?.state === SESSION.AWAIT_MIJOZ_QUERY && text) {
      const staff = await this.findStaff(chatId);
      if (!staff) {
        await this.sessions.clear(chatId);
        await this.api.sendMessage(chatId, COPY.staffOnly());
        return;
      }
      await this.searchAndOfferCustomers(chatId, text, {
        staffUserId: staff.id,
        companyId: staff.companyId,
      });
      return;
    }
    if (session?.state === SESSION.AWAIT_STAFF_LOCATION && text) {
      await this.api.sendMessage(chatId, COPY.staffAskLocation(), {
        replyMarkup: this.api.staffLocationPromptKeyboard(),
      });
      return;
    }

    await this.api.sendMessage(chatId, CUSTOMER_COPY.unknown());
  }

  private async handleStaffLocationStart(chatId: string): Promise<void> {
    if (isCompanyBotRuntime()) {
      await this.api.sendMessage(chatId, COPY.staffUsePlatformBot());
      return;
    }
    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.staffOnly());
      return;
    }
    if (!staffBotCaps(staff.role).location) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    await this.sessions.set(chatId, SESSION.AWAIT_STAFF_LOCATION, {
      staffUserId: staff.id,
      companyId: staff.companyId,
    });
    await this.api.sendMessage(chatId, COPY.staffAskLocation(), {
      replyMarkup: this.api.staffLocationPromptKeyboard(),
    });
  }

  private async handleStart(
    chatId: string,
    text: string,
    telegramUsername?: string | null,
  ): Promise<void> {
    const parts = text.split(/\s+/);
    const payload = parts[1] ?? '';
    const companyBot = isCompanyBotRuntime();
    const runtime = getTelegramBotRuntime();

    if (payload.startsWith('staff_')) {
      if (companyBot) {
        await this.api.sendMessage(chatId, COPY.staffUsePlatformBot());
        return;
      }
      const token = payload.slice('staff_'.length);
      const result = await this.links.consumeStaffToken(
        token,
        chatId,
        telegramUsername,
      );
      if (!result.ok) {
        await this.api.sendMessage(chatId, result.message);
        return;
      }
      await this.sessions.clear(chatId);
      await this.api.sendMessage(
        chatId,
        COPY.staffLinked(result.fullName, result.role, result.companyName),
        { replyMarkup: this.api.staffReplyKeyboard(result.role) },
      );
      return;
    }

    if (companyBot && runtime?.companyId) {
      // Birinchi tashrifda tilni eslab qolamiz va almashtirishni taklif
      // qilamiz — ruscha Telegram'li mijozga avtomatik ruscha chiqadi.
      const firstVisit = !(await this.flow.storedLocale(chatId));
      const contact = await this.loadCompanyContact(runtime.companyId);
      const settings = await this.flow.settingsFor(runtime.companyId);
      const bits = this.contactBits(contact, settings.hours);
      const linked = await this.customerRepo.findOne({
        where: { telegramChatId: chatId, companyId: runtime.companyId },
      });
      if (linked) {
        await this.api.sendMessage(
          chatId,
          CUSTOMER_COPY.alreadyLinked(
            contact?.name ?? L('Korxona', 'Компания'),
            settings.ordering,
            bits,
          ),
          { replyMarkup: customerKeyboard({ ordering: settings.ordering }) },
        );
      } else {
        await this.sessions.set(chatId, SESSION.AWAIT_CUSTOMER_CONTACT, null);
        await this.api.sendMessage(
          chatId,
          CUSTOMER_COPY.welcome(contact?.name ?? L('Korxona', 'Компания'), true, {
            ordering: settings.ordering,
            contact: bits,
          }),
          { replyMarkup: prospectKeyboard({ ordering: settings.ordering }) },
        );
      }
      if (firstVisit) {
        // Taxmin qilingan tilni eslab qolamiz — aks holda tanlov oynasi
        // mijoz tanlamaguncha har /start da qayta chiqardi.
        await this.flow.saveLocale(chatId, getBotLocale());
        await this.flow.sendLanguagePicker(chatId);
      }
      return;
    }

    const existingCustomer = await this.customerRepo.findOne({
      where: { telegramChatId: chatId },
      relations: ['company'],
    });
    if (existingCustomer) {
      if (companyHasCustomerBot(existingCustomer.company)) {
        const link = companyBotDeepLink(
          existingCustomer.company.telegramBotUsername,
        );
        await this.api.sendMessage(
          chatId,
          CUSTOMER_COPY.useCompanyBot(
            existingCustomer.company.name,
            existingCustomer.company.telegramBotUsername,
            link,
          ),
        );
        return;
      }
      const contact = await this.loadCompanyContact(existingCustomer.companyId);
      const settings = await this.flow.settingsFor(existingCustomer.companyId);
      await this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.alreadyLinked(
          existingCustomer.company?.name ?? L('Korxona', 'Компания'),
          settings.ordering,
          this.contactBits(contact, settings.hours),
        ),
        { replyMarkup: customerKeyboard({ ordering: settings.ordering }) },
      );
      return;
    }

    const existingStaff = await this.findStaff(chatId);
    if (existingStaff) {
      await this.api.sendMessage(
        chatId,
        COPY.staffWelcome(
          existingStaff.fullName,
          existingStaff.role,
          existingStaff.company?.name,
        ),
        { replyMarkup: this.staffKeyboard(existingStaff) },
      );
      return;
    }

    await this.sessions.set(chatId, SESSION.AWAIT_CUSTOMER_CONTACT, null);
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.welcome('Cleanet', false, { ordering: false }),
      { replyMarkup: contactOnlyKeyboard() },
    );
  }

  private contactBits(
    contact: CompanyContact | null,
    hours: ContactBits['hours'],
  ): ContactBits {
    return {
      phone: contact?.phone ?? null,
      address: contact?.address ?? null,
      hours: hours ?? null,
    };
  }

  /** Korxona mijoz boti uchun nom / mijozlar aloqa telefoni / manzil. */
  private async resolveCompanyBotContact(
    companyId: string,
  ): Promise<ContactBits & { name: string }> {
    const contact = await this.loadCompanyContact(companyId);
    return {
      name: contact?.name ?? L('Korxona', 'Компания'),
      phone: contact?.phone ?? null,
      address: contact?.address ?? null,
      hours: contact?.hours ?? null,
    };
  }

  /**
   * Chat qaysi korxonaga tegishli: korxona botida — botning o'zi,
   * platforma botida — bog'langan mijozning korxonasi. Bog'lanmagan odam
   * platforma botida hech qaysi korxonaga tegishli emas.
   */
  private async companyIdForChat(chatId: string): Promise<string | null> {
    const runtime = getTelegramBotRuntime();
    if (isCompanyBotRuntime() && runtime?.companyId) return runtime.companyId;
    const customer = await this.customerRepo.findOne({
      where: { telegramChatId: chatId },
      select: ['id', 'companyId'],
    });
    return customer?.companyId ?? null;
  }

  private findLinkedCustomer(chatId: string): Promise<Customer | null> {
    const runtime = getTelegramBotRuntime();
    return this.customerRepo.findOne({
      where: runtime?.companyId
        ? { telegramChatId: chatId, companyId: runtime.companyId }
        : { telegramChatId: chatId },
      relations: ['company'],
    });
  }

  /**
   * Bog'langan mijozga to'liq menyu, korxona botidagi mehmonga ochiq qism.
   * «Buyurtma berish» tugmasi korxona sozlamasiga bog'liq.
   */
  private async customerKeyboardFor(
    chatId: string,
  ): Promise<Record<string, unknown>> {
    const companyId = await this.companyIdForChat(chatId);
    const ordering = await this.flow.orderingFor(companyId, chatId);
    if (await this.findLinkedCustomer(chatId)) {
      return customerKeyboard({ ordering });
    }
    return isCompanyBotRuntime()
      ? prospectKeyboard({ ordering })
      : contactOnlyKeyboard();
  }

  private async loadCompanyContact(
    companyId: string,
  ): Promise<CompanyContact | null> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: [
        'id',
        'name',
        'phone',
        'customerPhone',
        'address',
        'telegramBotDescription',
        'attendanceRules',
      ],
    });
    if (!company) return null;
    // Sex nuqtasi davomat sozlamasida bir marta xaritada belgilanadi —
    // mijozga «qayerga olib boraman?» degan savolga javob shu nuqta.
    const location = resolveAttendanceRules(company.attendanceRules).location;
    const settings = await this.flow.settingsFor(companyId);
    return {
      name: company.name?.trim() || L('Korxona', 'Компания'),
      phone: company.customerPhone?.trim() || company.phone?.trim() || null,
      address: company.address?.trim() || null,
      location: location ? { lat: location.lat, lng: location.lng } : null,
      description: company.telegramBotDescription?.trim() || null,
      hours: settings.hours,
    };
  }

  private async sendCompanyContact(chatId: string): Promise<void> {
    const companyId = await this.companyIdForChat(chatId);
    const contact = companyId ? await this.loadCompanyContact(companyId) : null;
    const keyboard = await this.customerKeyboardFor(chatId);

    if (!contact) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: keyboard,
      });
      return;
    }
    const text = formatCompanyContact(
      contact,
      isWithinCustomerHours(contact.hours),
    );

    if (contact.location) {
      // Inline tugma bilan klaviatura bitta xabarda bo'lolmaydi: avval
      // menyu, keyin xarita tugmasi bilan karta.
      await this.api.sendMessage(chatId, text, {
        replyMarkup: this.api.inlineKeyboard([
          [
            {
              text: L('🗺 Xaritada ochish', '🗺 Открыть карту'),
              url: companyMapUrl(contact.location),
            },
          ],
        ]),
      });
      await this.api.sendLocation(
        chatId,
        contact.location.lat,
        contact.location.lng,
      );
      return;
    }

    await this.api.sendMessage(chatId, text, { replyMarkup: keyboard });
  }

  private async sendServiceCatalog(chatId: string): Promise<void> {
    const companyId = await this.companyIdForChat(chatId);
    const keyboard = await this.customerKeyboardFor(chatId);
    if (!companyId) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: keyboard,
      });
      return;
    }
    const [company, services] = await Promise.all([
      this.companyRepo.findOne({
        where: { id: companyId },
        select: ['id', 'name'],
      }),
      this.serviceRepo.find({
        where: { companyId, isActive: true },
        select: [
          'id',
          'name',
          'pricePerUnit',
          'onSitePricePerUnit',
          'unitType',
          'fulfillmentScope',
        ],
      }),
    ]);
    await this.api.sendMessage(
      chatId,
      formatServiceCatalog(
        company?.name?.trim() || L('Korxona', 'Компания'),
        services,
      ),
      { replyMarkup: keyboard },
    );
  }

  private async sendCustomerAccount(chatId: string): Promise<void> {
    const customer = await this.findLinkedCustomer(chatId);
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: await this.customerKeyboardFor(chatId),
      });
      return;
    }
    const open = await this.orderRepo.find({
      where: {
        companyId: customer.companyId,
        customerId: customer.id,
        status: Not(
          In([OrderLifecycleStatus.COMPLETED, OrderLifecycleStatus.CANCELLED]),
        ),
      },
      order: { orderNumber: 'DESC' },
      take: 10,
    });
    const payRows = await this.flow.payButtons(customer);
    await this.api.sendMessage(
      chatId,
      formatCustomerAccount({
        companyName: customer.company?.name?.trim() || L('Korxona', 'Компания'),
        fullName: customer.fullName,
        debtBalance: Number(customer.debtBalance) || 0,
        debtDueText: formatBusinessDate(customer.debtDueAt),
        openOrders: open.map((o) => ({
          orderNumber: o.orderNumber,
          statusTitle: customerFacingStatus(o.status, o.fulfillmentMode).title,
          total: Number(o.totalAmount) || 0,
          paid: Number(o.paidAmount) || 0,
          waived: Number(o.waivedAmount) || 0,
        })),
      }),
      {
        // Onlayn Click bo'lsa — to'lov tugmalari (inline); menyu klaviaturasi
        // doimiy, u ekrandan ketmaydi.
        replyMarkup: payRows.length
          ? this.api.inlineKeyboard(payRows)
          : await this.customerKeyboardFor(chatId),
      },
    );
  }

  private async sendHelp(chatId: string): Promise<void> {
    const staff = await this.findStaff(chatId);
    if (staff) {
      await this.api.sendMessage(
        chatId,
        COPY.staffHelp(staff.role, staff.company?.name),
        {
          replyMarkup: this.staffKeyboard(staff),
        },
      );
      return;
    }
    const customer = await this.findLinkedCustomer(chatId);
    const companyId = await this.companyIdForChat(chatId);
    const contact = companyId
      ? await this.resolveCompanyBotContact(companyId)
      : null;
    const { ordering } = await this.flow.settingsFor(companyId);
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.help(Boolean(customer), {
        companyName: contact?.name ?? null,
        ordering: ordering && Boolean(companyId),
        contact: contact ?? undefined,
      }),
      {
        // Menyuda til tugmasi yo'q (qatorni siqardi) — u shu yerda.
        // Bog'lanmagan platforma mehmoniga esa kontakt tugmasi kerakroq.
        replyMarkup:
          customer || isCompanyBotRuntime()
            ? this.api.inlineKeyboard(languageInlineRows())
            : await this.customerKeyboardFor(chatId),
      },
    );
  }

  private async handleStatusCommand(
    chatId: string,
    text: string,
  ): Promise<void> {
    if (isCompanyBotRuntime()) {
      await this.api.sendMessage(chatId, COPY.staffUsePlatformBot());
      return;
    }
    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.staffOnly());
      return;
    }
    if (!staffBotCaps(staff.role).status) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    const arg = text.replace(/^\/status\s*/i, '').trim();
    if (!arg || arg === `📦 ${BTN.STATUS}`) {
      await this.sessions.set(chatId, SESSION.AWAIT_ORDER_STATUS, {
        staffUserId: staff.id,
        companyId: staff.companyId,
      });
      await this.api.sendMessage(chatId, COPY.askOrderNumber());
      return;
    }
    await this.replyOrderStatus(chatId, arg, staff);
  }

  private async replyOrderStatus(
    chatId: string,
    raw: string,
    staff?: User | null,
  ): Promise<void> {
    const user =
      staff ??
      (await this.findStaff(chatId));
    if (!user) {
      await this.api.sendMessage(chatId, COPY.staffOnly());
      return;
    }
    const num = parseInt(raw.replace(/\D/g, ''), 10);
    if (!Number.isFinite(num) || num <= 0) {
      await this.api.sendMessage(chatId, COPY.askOrderNumber());
      return;
    }
    const order = await this.orderRepo.findOne({
      where: { companyId: user.companyId, orderNumber: num },
      relations: ['customer'],
    });
    await this.sessions.clear(chatId);
    if (!order) {
      await this.api.sendMessage(chatId, COPY.orderNotFound(num), {
        replyMarkup: this.staffKeyboard(user),
      });
      return;
    }
    const statusLabelText = statusLabel(order.status);
    const customerName = order.customer?.fullName ?? '—';
    const phone = order.customer?.phoneNumber ?? '—';
    await this.api.sendMessage(
      chatId,
      COPY.orderStatus(order.orderNumber, statusLabelText, customerName, phone),
      { replyMarkup: this.staffKeyboard(user) },
    );
  }

  private async handleCustomerOrdersCommand(
    chatId: string,
    text: string,
  ): Promise<void> {
    const runtime = getTelegramBotRuntime();
    const customer = await this.customerRepo.findOne({
      where: runtime?.companyId
        ? { telegramChatId: chatId, companyId: runtime.companyId }
        : { telegramChatId: chatId },
    });
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: contactOnlyKeyboard(),
      });
      return;
    }

    // Menyu tugmasi (istalgan tilda) — argument yo'q; `/buyurtmalar 12`.
    const arg = matchCustomerButton(text)
      ? ''
      : text.replace(/^\/buyurtmalar?\s*/i, '').trim();
    const num = parseInt(arg.replace(/\D/g, ''), 10);
    if (Number.isFinite(num) && num > 0 && arg) {
      await this.replyCustomerOrderDetail(chatId, customer, num);
      return;
    }

    // Botdan yuborilgan, hali ko'rilmagan so'rov — tepada. Busiz mijoz
    // so'rov yuborgach shu yerga kirib «buyurtma yo'q» ni ko'rar va
    // so'rovi yo'qolgan deb o'ylardi.
    const hasRequest = await this.flow.sendPendingRequest(chatId, customer);

    const orders = await this.orderRepo.find({
      where: { companyId: customer.companyId, customerId: customer.id },
      relations: ['items', 'items.service', 'customer'],
      order: { orderNumber: 'DESC' },
      take: 8,
    });

    if (orders.length === 0) {
      if (!hasRequest) {
        await this.api.sendMessage(chatId, CUSTOMER_COPY.ordersEmpty(), {
          replyMarkup: await this.customerKeyboardFor(chatId),
        });
      }
      return;
    }

    if (orders.length === 1) {
      await this.api.sendMessage(
        chatId,
        formatCustomerOrderDetail(orders[0]),
        { replyMarkup: await this.customerKeyboardFor(chatId) },
      );
      return;
    }

    const lines = orders.map((o) => formatOrderListLine(o));
    const rows = orders.map((o) => [
      {
        text: formatCustomerOrderButton(o),
        callback_data: `co:${o.orderNumber}`,
      },
    ]);
    await this.api.sendMessage(chatId, CUSTOMER_COPY.ordersList(lines), {
      replyMarkup: this.api.inlineKeyboard(rows),
    });
  }

  private async replyCustomerOrderDetail(
    chatId: string,
    customer: Customer,
    orderNumber: number,
  ): Promise<void> {
    const order = await this.orderRepo.findOne({
      where: {
        companyId: customer.companyId,
        customerId: customer.id,
        orderNumber,
      },
      relations: ['items', 'items.service', 'customer'],
    });
    if (!order) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.orderNotFound(orderNumber), {
        replyMarkup: await this.customerKeyboardFor(chatId),
      });
      return;
    }
    await this.api.sendMessage(chatId, formatCustomerOrderDetail(order), {
      replyMarkup: await this.customerKeyboardFor(chatId),
    });
  }

  private async handleContact(
    chatId: string,
    rawPhone: string,
    meta?: {
      username?: string | null;
      linkedPhone?: string | null;
      ownContact?: boolean;
      suggestedName?: string;
    },
  ): Promise<void> {
    const phone = normalizeUzPhone(rawPhone);
    if (!phone) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.phoneInvalid());
      return;
    }

    const linkMeta = {
      username: meta?.username,
      linkedPhone: meta?.linkedPhone ?? phone,
    };

    const runtime = getTelegramBotRuntime();
    if (isCompanyBotRuntime() && runtime?.companyId) {
      const customers = await this.findCustomersByPhoneDigits(
        phone,
        runtime.companyId,
      );
      if (customers.length === 0) {
        const contact = await this.resolveCompanyBotContact(runtime.companyId);
        const { ordering } = await this.flow.settingsFor(runtime.companyId);
        // Raqami tasdiqlangan yangi odam — «topilmadi» deb to'xtatmay,
        // darhol buyurtma so'roviga (ism so'raladi). Ilgari u «Buyurtma
        // berish» ni bosib, kontaktni IKKINCHI marta ulashishi kerak edi.
        if (ordering && meta?.ownContact) {
          await this.flow.startOrderForNewContact(chatId, {
            companyId: runtime.companyId,
            phone,
            suggestedName: meta.suggestedName || null,
          });
          return;
        }
        await this.api.sendMessage(
          chatId,
          CUSTOMER_COPY.phoneNotFound(phone, {
            companyName: contact.name,
            ordering,
            contact,
          }),
          { replyMarkup: prospectKeyboard({ ordering }) },
        );
        await this.sessions.clear(chatId);
        return;
      }
      await this.linkCustomer(chatId, customers[0], linkMeta);
      return;
    }

    const customers = await this.findCustomersByPhoneDigits(phone);
    if (customers.length === 0) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.phoneNotFound(phone), {
        replyMarkup: this.api.removeKeyboard(),
      });
      await this.sessions.clear(chatId);
      return;
    }

    const uniqueByCompany = new Map<string, Customer>();
    for (const c of customers) {
      if (!uniqueByCompany.has(c.companyId)) uniqueByCompany.set(c.companyId, c);
    }
    const all = [...uniqueByCompany.values()];
    const platformEligible = all.filter((c) => !companyHasCustomerBot(c.company));
    const companyBotOnly = all.filter((c) => companyHasCustomerBot(c.company));

    if (platformEligible.length === 0 && companyBotOnly.length > 0) {
      const lines = companyBotOnly.map((c) => {
        const u = c.company?.telegramBotUsername ?? '';
        const link = companyBotDeepLink(u);
        return `${c.company?.name ?? 'Korxona'}: ${link ?? `@${u}`}`;
      });
      await this.api.sendMessage(chatId, CUSTOMER_COPY.useCompanyBotsList(lines), {
        replyMarkup: this.api.removeKeyboard(),
      });
      await this.sessions.clear(chatId);
      return;
    }

    if (platformEligible.length === 1) {
      await this.linkCustomer(chatId, platformEligible[0], linkMeta);
      return;
    }

    await this.sessions.set(chatId, SESSION.AWAIT_COMPANY_PICK, {
      phone,
      customerIds: platformEligible.map((c) => c.id),
      username: linkMeta.username ?? null,
    });

    const rows = platformEligible.map((c) => [
      {
        text: c.company?.name ?? 'Korxona',
        callback_data: `pick_co:${c.id}`,
      },
    ]);
    await this.api.sendMessage(chatId, muted(L('Klaviatura yopildi…', 'Клавиатура скрыта…')), {
      replyMarkup: this.api.removeKeyboard(),
    });
    await this.api.sendMessage(chatId, CUSTOMER_COPY.pickCompany(), {
      replyMarkup: this.api.inlineKeyboard(rows),
    });
  }

  /**
   * Telefonni format farqlaridan qat'i nazar topadi:
   * +998901234567, +998 90 123 45 67, 998901234567, 901234567 — bir xil.
   */
  private async findCustomersByPhoneDigits(
    phoneOrRaw: string,
    companyId?: string,
  ): Promise<Customer[]> {
    const local = uzPhoneLocalDigits(phoneOrRaw);
    if (!local) return [];

    // Ustün nomlarini DB sifatida quote qilamiz — TypeORM property deb parse qilmasin
    // (aks holda "Cannot read properties of undefined (reading 'databaseName')").
    const qb = this.customerRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.company', 'company')
      .where(
        `(RIGHT(regexp_replace(COALESCE("c"."phone_number", ''), '\\D', '', 'g'), 9) = :local
          OR (
            "c"."phone_number2" IS NOT NULL
            AND RIGHT(regexp_replace("c"."phone_number2", '\\D', '', 'g'), 9) = :local
          ))`,
        { local },
      )
      .orderBy('c.createdAt', 'DESC')
      .take(20);

    if (companyId) {
      qb.andWhere('c.companyId = :companyId', { companyId });
    }

    return qb.getMany();
  }

  private async linkCustomer(
    chatId: string,
    customer: Customer,
    meta?: { username?: string | null; linkedPhone?: string | null },
  ): Promise<void> {
    if (
      !isCompanyBotRuntime() &&
      companyHasCustomerBot(customer.company)
    ) {
      const link = companyBotDeepLink(customer.company?.telegramBotUsername);
      await this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.useCompanyBot(
          customer.company?.name ?? 'Korxona',
          customer.company?.telegramBotUsername,
          link,
        ),
      );
      return;
    }
    if (
      isCompanyBotRuntime() &&
      getTelegramBotRuntime()?.companyId &&
      customer.companyId !== getTelegramBotRuntime()?.companyId
    ) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.wrongCompany());
      return;
    }

    const taken = await this.customerRepo.findOne({
      where: { telegramChatId: chatId },
    });
    if (taken && taken.id !== customer.id) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.accountTaken());
      return;
    }

    customer.telegramChatId = chatId;
    const cleanUser = meta?.username?.replace(/^@/, '').trim();
    if (cleanUser) customer.telegramUsername = cleanUser;
    if (meta?.linkedPhone) {
      customer.telegramLinkedPhone =
        normalizeUzPhone(meta.linkedPhone) ??
        (meta.linkedPhone.trim() || null);
    }
    await this.customerRepo.save(customer);
    await this.sessions.clear(chatId);

    const companyName =
      customer.company?.name ??
      (await this.companyRepo.findOne({ where: { id: customer.companyId } }))
        ?.name ??
      'korxona';

    const { ordering } = await this.flow.settingsFor(customer.companyId);
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.linked(customer.fullName, companyName, ordering),
      { replyMarkup: customerKeyboard({ ordering }) },
    );
  }

  /** Bog‘langan chat uchun @username ni yangilaydi (foydalanuvchi o‘zgartirishi mumkin). */
  private async refreshLinkedUsername(
    chatId: string,
    username: string,
  ): Promise<void> {
    const clean = username.replace(/^@/, '').trim();
    if (!clean) return;

    const staff = await this.userRepo.findOne({
      where: { telegramChatId: chatId },
    });
    if (staff) {
      if (staff.telegramUsername !== clean) {
        staff.telegramUsername = clean;
        await this.userRepo.save(staff);
      }
      return;
    }

    const customer = await this.customerRepo.findOne({
      where: { telegramChatId: chatId },
    });
    if (customer && customer.telegramUsername !== clean) {
      customer.telegramUsername = clean;
      await this.customerRepo.save(customer);
    }
  }

  private async handleCallback(cb: TgCallbackQuery): Promise<void> {
    const chatId = String(cb.message?.chat.id ?? cb.from.id);
    const data = cb.data ?? '';
    await this.api.answerCallbackQuery(cb.id, '✅');

    // ─── Mijoz: til, buyurtma so'rovi, baho, to'lov ───
    if (data === 'lang:uz' || data === 'lang:ru') {
      const locale = data === 'lang:ru' ? 'ru' : 'uz';
      await this.flow.applyLanguage(chatId, locale, () =>
        withBotLocale(locale, () => this.customerKeyboardFor(chatId)),
      );
      return;
    }
    if (data.startsWith('ord:')) {
      await this.flow.handleOrderCallback(chatId, data, cb.message?.message_id, () =>
        this.customerKeyboardFor(chatId),
      );
      return;
    }
    if (data.startsWith(RATE_CALLBACK_PREFIX)) {
      await this.flow.handleRateCallback(
        chatId,
        data,
        await this.findLinkedCustomer(chatId),
        () => this.customerKeyboardFor(chatId),
      );
      return;
    }
    if (data.startsWith('req_x:')) {
      await this.flow.handleRequestCancel(
        chatId,
        data.slice('req_x:'.length),
        await this.findLinkedCustomer(chatId),
        () => this.customerKeyboardFor(chatId),
      );
      return;
    }
    if (data.startsWith('pay:')) {
      await this.flow.handlePayCallback(
        chatId,
        data,
        await this.findLinkedCustomer(chatId),
      );
      return;
    }

    if (
      data === 'os_pool' ||
      data === 'os_mine' ||
      data.startsWith('os_claim:') ||
      data.startsWith('os_route:') ||
      data.startsWith('os_arrive:') ||
      data.startsWith('os_release:') ||
      data.startsWith('os_unroute:') ||
      data.startsWith('os_done:')
    ) {
      await this.handleOnSiteCallback(chatId, data);
      return;
    }

    if (data.startsWith('pick_co:')) {
      const customerId = data.slice('pick_co:'.length);
      const customer = await this.customerRepo.findOne({
        where: { id: customerId },
        relations: ['company'],
      });
      if (!customer) {
        await this.api.sendMessage(chatId, CUSTOMER_COPY.customerMissing());
        return;
      }
      const session = await this.sessions.get(chatId);
      const payload = session?.payload as
        | { phone?: string; username?: string | null }
        | null
        | undefined;
      await this.linkCustomer(chatId, customer, {
        username: cb.from?.username ?? payload?.username,
        linkedPhone: payload?.phone,
      });
      return;
    }

    if (data.startsWith('co:')) {
      const orderNumber = parseInt(data.slice('co:'.length), 10);
      const customer = await this.customerRepo.findOne({
        where: { telegramChatId: chatId },
      });
      if (!customer) {
        await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
          replyMarkup: contactOnlyKeyboard(),
        });
        return;
      }
      if (!Number.isFinite(orderNumber) || orderNumber <= 0) {
        await this.api.sendMessage(chatId, CUSTOMER_COPY.ordersEmpty(), {
          replyMarkup: await this.customerKeyboardFor(chatId),
        });
        return;
      }
      await this.replyCustomerOrderDetail(chatId, customer, orderNumber);
      return;
    }

    if (data.startsWith('pick_cust:')) {
      const customerId = data.slice('pick_cust:'.length);
      const session = await this.sessions.get(chatId);
      if (
        !session ||
        (session.state !== SESSION.AWAIT_STAFF_CUSTOMER_PICK &&
          session.state !== SESSION.AWAIT_STAFF_CUSTOMER)
      ) {
        await this.api.sendMessage(chatId, COPY.sessionExpired());
        return;
      }
      const lat = Number(session.payload?.lat);
      const lng = Number(session.payload?.lng);
      const staffUserId = String(session.payload?.staffUserId ?? '');
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !staffUserId) {
        await this.api.sendMessage(chatId, COPY.locationDataMissing());
        await this.sessions.clear(chatId);
        return;
      }
      await this.applyStaffLocationUpdate(
        chatId,
        staffUserId,
        customerId,
        lat,
        lng,
      );
      return;
    }

    if (data.startsWith('view_loc:')) {
      const customerId = data.slice('view_loc:'.length);
      await this.sendStaffCustomerCurrentLocation(chatId, customerId);
      return;
    }

    if (data.startsWith('loc_cust:')) {
      const customerId = data.slice('loc_cust:'.length);
      const staff = await this.findStaff(chatId);
      if (!staff || !staffBotCaps(staff.role).location) {
        await this.api.sendMessage(chatId, COPY.featureDenied(), {
          replyMarkup: this.staffKeyboard(staff),
        });
        return;
      }
      const customer = await this.customerRepo.findOne({
        where: { id: customerId, companyId: staff.companyId },
      });
      if (!customer) {
        await this.api.sendMessage(chatId, COPY.customerWrongCompany(), {
          replyMarkup: this.staffKeyboard(staff),
        });
        return;
      }
      const lat = Number(customer.locationLat);
      const lng = Number(customer.locationLng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        await this.api.sendMessage(
          chatId,
          COPY.customerCurrentLocation(customer.fullName, customer.phoneNumber),
        );
        await this.api.sendLocation(chatId, lat, lng);
      }
      await this.sessions.set(chatId, SESSION.AWAIT_STAFF_LOCATION, {
        staffUserId: staff.id,
        companyId: staff.companyId,
        customerId: customer.id,
      });
      await this.api.sendMessage(
        chatId,
        COPY.staffAskLocationForCustomer(
          customer.fullName,
          customer.phoneNumber,
        ),
        { replyMarkup: this.api.staffLocationPromptKeyboard() },
      );
    }
  }

  private async handleLocation(
    chatId: string,
    lat: number,
    lng: number,
  ): Promise<void> {
    const staff = await this.findStaff(chatId);
    if (staff && STAFF_LOCATION_ROLES.includes(staff.role)) {
      const session = await this.sessions.get(chatId);
      const preselectedId = session?.payload?.customerId;
      if (
        session?.state === SESSION.AWAIT_STAFF_LOCATION &&
        typeof preselectedId === 'string' &&
        preselectedId
      ) {
        await this.applyStaffLocationUpdate(
          chatId,
          staff.id,
          preselectedId,
          lat,
          lng,
        );
        return;
      }

      await this.sessions.set(chatId, SESSION.AWAIT_STAFF_CUSTOMER, {
        lat,
        lng,
        staffUserId: staff.id,
        companyId: staff.companyId,
      });
      await this.api.sendMessage(chatId, COPY.locationAskCustomer(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }

    const customer = await this.customerRepo.findOne({
      where: { telegramChatId: chatId },
    });
    if (customer) {
      await this.saveCustomerLocation(
        customer,
        lat,
        lng,
        CustomerLocationSource.TELEGRAM_CUSTOMER,
        null,
      );
      await this.api.sendMessage(chatId, CUSTOMER_COPY.locationSaved(), {
        replyMarkup: await this.customerKeyboardFor(chatId),
      });
      return;
    }

    await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
  }

  private async handleStaffCustomerSearchCommand(
    chatId: string,
    text: string,
  ): Promise<void> {
    if (isCompanyBotRuntime()) {
      await this.api.sendMessage(chatId, COPY.staffUsePlatformBot());
      return;
    }
    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.staffOnly());
      return;
    }
    if (!staffBotCaps(staff.role).search) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    const query = text.replace(/^\/mijoz\s*/i, '').trim();
    if (!query || query === `🔎 ${BTN.SEARCH}`) {
      await this.sessions.set(chatId, SESSION.AWAIT_MIJOZ_QUERY, {
        staffUserId: staff.id,
        companyId: staff.companyId,
      });
      await this.api.sendMessage(chatId, COPY.askCustomerQuery());
      return;
    }
    const session = await this.sessions.get(chatId);
    const payload =
      session?.state === SESSION.AWAIT_STAFF_CUSTOMER ||
      session?.state === SESSION.AWAIT_STAFF_CUSTOMER_PICK
        ? session.payload
        : {
            staffUserId: staff.id,
            companyId: staff.companyId,
          };
    await this.searchAndOfferCustomers(chatId, query, {
      ...payload,
      staffUserId: staff.id,
      companyId: staff.companyId,
    });
  }

  private async searchAndOfferCustomers(
    chatId: string,
    query: string,
    payload: Record<string, unknown> | null | undefined,
  ): Promise<void> {
    const companyId = String(payload?.companyId ?? '');
    const staffUserId = String(payload?.staffUserId ?? '');
    if (!companyId || !staffUserId) {
      await this.api.sendMessage(chatId, COPY.sessionMissing());
      return;
    }

    const phone = normalizeUzPhone(query);
    let customers: Customer[];
    if (phone) {
      customers = await this.findCustomersByPhoneDigits(phone, companyId);
      customers = customers.slice(0, 8);
    } else {
      customers = await this.customerRepo.find({
        where: { companyId, fullName: ILike(`%${query}%`) },
        take: 8,
      });
    }

    if (customers.length === 0) {
      await this.api.sendMessage(chatId, COPY.customerNotFoundSearch());
      return;
    }

    const lat = payload?.lat;
    const lng = payload?.lng;
    await this.sessions.set(chatId, SESSION.AWAIT_STAFF_CUSTOMER_PICK, {
      ...payload,
      lat,
      lng,
      staffUserId,
      companyId,
    });

    if (customers.length === 1 && lat != null && lng != null) {
      await this.applyStaffLocationUpdate(
        chatId,
        staffUserId,
        customers[0].id,
        Number(lat),
        Number(lng),
      );
      return;
    }

    // Faqat qidiruv (lokatsiyasiz) — joriy ko‘rish + yangilash
    if (lat == null || lng == null) {
      const staff = await this.findStaff(chatId);
      const canUpdate = Boolean(staff && staffBotCaps(staff.role).location);
      await this.sessions.set(chatId, SESSION.AWAIT_STAFF_CUSTOMER_PICK, {
        staffUserId,
        companyId,
        mode: canUpdate ? 'request_location' : 'view_only',
      });

      const rows = customers.flatMap((c) => {
        const hasLoc = Boolean(c.locationLat && c.locationLng);
        const header = [
          {
            text: `${hasLoc ? '📍' : '👤'} ${c.fullName} · ${c.phoneNumber}`.slice(
              0,
              64,
            ),
            callback_data: `view_loc:${c.id}`,
          },
        ];
        const actions: { text: string; callback_data: string }[] = [
          {
            text: hasLoc ? '🗺️ Joriy lokatsiya' : '🗺️ Lokatsiya yo‘q',
            callback_data: `view_loc:${c.id}`,
          },
        ];
        if (canUpdate) {
          actions.push({
            text: '📍 Yangilash',
            callback_data: `loc_cust:${c.id}`,
          });
        }
        return [header, actions];
      });

      await this.api.sendMessage(chatId, COPY.pickCustomerForLocation(), {
        replyMarkup: this.api.inlineKeyboard(rows),
      });
      return;
    }

    const rows = customers.map((c) => [
      {
        text: `${c.fullName} · ${c.phoneNumber}`,
        callback_data: `pick_cust:${c.id}`,
      },
    ]);
    await this.api.sendMessage(chatId, COPY.pickCustomer(), {
      replyMarkup: this.api.inlineKeyboard(rows),
    });
  }

  private async applyStaffLocationUpdate(
    chatId: string,
    staffUserId: string,
    customerId: string,
    lat: number,
    lng: number,
  ): Promise<void> {
    const staff = await this.userRepo.findOne({ where: { id: staffUserId } });
    if (!staff || !STAFF_LOCATION_ROLES.includes(staff.role)) {
      await this.api.sendMessage(chatId, COPY.forbidden());
      await this.sessions.clear(chatId);
      return;
    }

    const customer = await this.customerRepo.findOne({
      where: { id: customerId, companyId: staff.companyId },
    });
    if (!customer) {
      await this.api.sendMessage(chatId, COPY.customerWrongCompany());
      await this.sessions.clear(chatId);
      return;
    }

    await this.saveCustomerLocation(
      customer,
      lat,
      lng,
      CustomerLocationSource.TELEGRAM_STAFF,
      staff.id,
    );
    await this.sessions.clear(chatId);
    await this.api.sendMessage(
      chatId,
      COPY.locationUpdatedStaff(customer.fullName, customer.phoneNumber),
      { replyMarkup: this.staffKeyboard(staff) },
    );
    await this.api.sendLocation(chatId, lat, lng);
  }

  private async sendStaffCustomerCurrentLocation(
    chatId: string,
    customerId: string,
  ): Promise<void> {
    const staff = await this.findStaff(chatId);
    if (!staff || !staffBotCaps(staff.role).search) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    const customer = await this.customerRepo.findOne({
      where: { id: customerId, companyId: staff.companyId },
    });
    if (!customer) {
      await this.api.sendMessage(chatId, COPY.customerWrongCompany(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }

    const lat = Number(customer.locationLat);
    const lng = Number(customer.locationLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      const rows =
        staffBotCaps(staff.role).location
          ? [
              [
                {
                  text: '📍 Lokatsiyani yangilash',
                  callback_data: `loc_cust:${customer.id}`,
                },
              ],
            ]
          : [];
      await this.api.sendMessage(
        chatId,
        COPY.customerLocationMissing(customer.fullName, customer.phoneNumber),
        {
          replyMarkup: rows.length
            ? this.api.inlineKeyboard(rows)
            : this.staffKeyboard(staff),
        },
      );
      return;
    }

    const mapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;
    await this.api.sendMessage(
      chatId,
      COPY.customerCurrentLocation(customer.fullName, customer.phoneNumber),
      {
        replyMarkup: this.api.inlineKeyboard([
          [{ text: '🧭 Google Maps', url: mapsUrl }],
          ...(staffBotCaps(staff.role).location
            ? [
                [
                  {
                    text: '📍 Yangilash',
                    callback_data: `loc_cust:${customer.id}`,
                  },
                ],
              ]
            : []),
        ]),
      },
    );
    await this.api.sendLocation(chatId, lat, lng);
  }

  private async saveCustomerLocation(
    customer: Customer,
    lat: number,
    lng: number,
    source: CustomerLocationSource,
    actorUserId: string | null,
  ): Promise<void> {
    customer.locationLat = lat.toFixed(7);
    customer.locationLng = lng.toFixed(7);
    await this.customerRepo.save(customer);

    await this.locationAuditRepo.save(
      this.locationAuditRepo.create({
        companyId: customer.companyId,
        customerId: customer.id,
        locationLat: lat.toFixed(7),
        locationLng: lng.toFixed(7),
        source,
        actorUserId,
      }),
    );
  }


  private async handleOnSitePool(chatId: string): Promise<void> {
    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.staffOnly());
      return;
    }
    if (!staffBotCaps(staff.role).onSiteTasks) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    await this.onSiteTasks.sendPool(chatId, staff);
  }

  private async handleOnSiteMyTasks(chatId: string): Promise<void> {
    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.staffOnly());
      return;
    }
    if (!staffBotCaps(staff.role).onSiteTasks) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    await this.onSiteTasks.sendMyTasks(chatId, staff);
  }

  private async handleOnSiteCallback(
    chatId: string,
    data: string,
  ): Promise<void> {
    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.staffOnly());
      return;
    }
    if (!staffBotCaps(staff.role).onSiteTasks) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    if (data === 'os_pool') {
      await this.onSiteTasks.sendPool(chatId, staff);
      return;
    }
    if (data === 'os_mine') {
      await this.onSiteTasks.sendMyTasks(chatId, staff);
      return;
    }
    if (data.startsWith('os_claim:')) {
      await this.onSiteTasks.claim(chatId, staff, data.slice('os_claim:'.length));
      return;
    }
    if (data.startsWith('os_route:')) {
      await this.onSiteTasks.confirmEnRoute(
        chatId,
        staff,
        data.slice('os_route:'.length),
      );
      return;
    }
    if (data.startsWith('os_arrive:')) {
      await this.onSiteTasks.arrive(
        chatId,
        staff,
        data.slice('os_arrive:'.length),
      );
      return;
    }
    if (data.startsWith('os_release:')) {
      await this.onSiteTasks.releaseClaim(
        chatId,
        staff,
        data.slice('os_release:'.length),
      );
      return;
    }
    if (data.startsWith('os_unroute:')) {
      await this.onSiteTasks.undoEnRoute(
        chatId,
        staff,
        data.slice('os_unroute:'.length),
      );
      return;
    }
    if (data.startsWith('os_done:')) {
      await this.onSiteTasks.complete(
        chatId,
        staff,
        data.slice('os_done:'.length),
      );
    }
  }

  private staffKeyboard(staff: User | null | undefined) {
    return this.api.staffReplyKeyboard(staff?.role);
  }

  private findStaff(chatId: string) {
    return this.userRepo.findOne({
      where: { telegramChatId: chatId },
      relations: ['company'],
    });
  }

  async sendToChat(chatId: string, text: string): Promise<void> {
    await this.api.sendMessage(chatId, text);
  }

  async findStaffByRoles(companyId: string, roles: UserRole[]) {
    return this.userRepo.find({
      where: { companyId, role: In(roles), isActive: true },
    });
  }
}
