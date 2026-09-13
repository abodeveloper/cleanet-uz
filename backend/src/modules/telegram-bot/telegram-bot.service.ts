import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, In, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  CustomerLocationSource,
  CustomerLocationUpdate,
} from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { TelegramApiService } from './telegram-api.service';
import { TelegramLinkService } from './telegram-link.service';
import { TelegramOnSiteTasksService } from './telegram-onsite-tasks.service';
import { TelegramSessionService } from './telegram-session.service';
import { COPY, BTN } from './telegram-copy';
import {
  getTelegramBotRuntime,
  isCompanyBotRuntime,
} from './telegram-bot-context';
import {
  formatCustomerOrderButton,
  formatCustomerOrderDetail,
  formatOrderListLine,
  statusLabel,
} from './telegram-order-format';
import { STAFF_LOCATION_ROLES, staffBotCaps } from './telegram-role';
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
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(CustomerLocationUpdate)
    private readonly locationAuditRepo: Repository<CustomerLocationUpdate>,
  ) {}

  async handleUpdate(update: TgUpdate): Promise<void> {
    try {
      if (update.callback_query) {
        await this.handleCallback(update.callback_query);
        return;
      }
      const message = update.message ?? update.edited_message;
      if (message) {
        await this.handleMessage(message);
      }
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
            'Xatolik yuz berdi. Iltimos, /start ni qayta bosing.',
          );
        } catch {
          /* ignore */
        }
      }
    }
  }

  /** BotFather menyusiga buyruqlarni yozadi. */
  async syncBotCommands(): Promise<boolean> {
    if (isCompanyBotRuntime()) {
      return this.api.setMyCommands([
        { command: 'start', description: 'Botni boshlash / bog‘lash' },
        { command: 'yordam', description: 'Yordam' },
        { command: 'buyurtmalar', description: 'Mening buyurtmalarim' },
        { command: 'aloqa', description: 'Korxona telefoni va manzili' },
        { command: 'bekor', description: 'Joriy amalni bekor qilish' },
      ]);
    }
    return this.api.setMyCommands([
      { command: 'start', description: 'Botni boshlash / bog‘lash' },
      { command: 'yordam', description: 'Yordam va buyruqlar' },
      { command: 'buyurtmalar', description: 'Mening buyurtmalarim (mijoz)' },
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

    if (text.startsWith('/start')) {
      await this.handleStart(chatId, text, tgUsername);
      return;
    }
    if (
      text === '/yordam' ||
      text === '/help' ||
      text === `📖 ${BTN.HELP}`
    ) {
      await this.sendHelp(chatId);
      return;
    }
    if (text === '/bekor' || text === `↩️ ${BTN.CANCEL}`) {
      await this.sessions.clear(chatId);
      const staff = await this.findStaff(chatId);
      await this.api.sendMessage(chatId, COPY.cancelled(), {
        replyMarkup: staff
          ? this.staffKeyboard(staff)
          : this.api.customerReplyKeyboard(),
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
    if (
      text.startsWith('/buyurtma') ||
      text === `📦 ${BTN.MY_ORDERS}`
    ) {
      await this.handleCustomerOrdersCommand(chatId, text);
      return;
    }
    if (text === `📞 ${BTN.COMPANY_INFO}` || text === '/aloqa') {
      await this.sendCompanyContact(chatId);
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

    await this.api.sendMessage(chatId, COPY.unknown());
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
      const linked = await this.customerRepo.findOne({
        where: { telegramChatId: chatId, companyId: runtime.companyId },
        relations: ['company'],
      });
      if (linked) {
        await this.api.sendMessage(
          chatId,
          COPY.customerAlreadyLinked(linked.company?.name ?? 'korxona', {
            phone:
              linked.company?.customerPhone?.trim() ||
              linked.company?.phone?.trim() ||
              null,
            address: linked.company?.address,
          }),
          { replyMarkup: this.api.customerReplyKeyboard() },
        );
        return;
      }
      await this.sessions.set(chatId, SESSION.AWAIT_CUSTOMER_CONTACT, null);
      const company = await this.companyRepo.findOne({
        where: { id: runtime.companyId },
        select: ['id', 'name', 'phone', 'customerPhone', 'address'],
      });
      await this.api.sendMessage(
        chatId,
        COPY.customerWelcome(company?.name?.trim() || 'Korxona', true, {
          phone: company?.customerPhone?.trim() || company?.phone?.trim() || null,
          address: company?.address,
        }),
        { replyMarkup: this.api.contactKeyboard() },
      );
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
          COPY.useCompanyBot(
            existingCustomer.company.name,
            existingCustomer.company.telegramBotUsername,
            link,
          ),
        );
        return;
      }
      await this.api.sendMessage(
        chatId,
        COPY.customerAlreadyLinked(existingCustomer.company?.name ?? 'korxona', {
          phone:
            existingCustomer.company?.customerPhone?.trim() ||
            existingCustomer.company?.phone?.trim() ||
            null,
          address: existingCustomer.company?.address,
        }),
        { replyMarkup: this.api.customerReplyKeyboard() },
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
    await this.api.sendMessage(chatId, COPY.customerWelcome('Cleanet'), {
      replyMarkup: this.api.contactKeyboard(),
    });
  }

  /** Korxona mijoz boti uchun nom / mijozlar aloqa telefoni / manzil. */
  private async resolveCompanyBotContact(
    companyId: string,
  ): Promise<{ name: string; phone: string | null; address: string | null }> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'name', 'phone', 'customerPhone', 'address'],
    });
    return {
      name: company?.name?.trim() || 'Korxona',
      phone: company?.customerPhone?.trim() || company?.phone?.trim() || null,
      address: company?.address ?? null,
    };
  }

  private async sendCompanyContact(chatId: string): Promise<void> {
    const runtime = getTelegramBotRuntime();
    let contact: {
      name: string;
      phone: string | null;
      address: string | null;
    } | null = null;

    if (isCompanyBotRuntime() && runtime?.companyId) {
      contact = await this.resolveCompanyBotContact(runtime.companyId);
    } else {
      const customer = await this.customerRepo.findOne({
        where: { telegramChatId: chatId },
        relations: ['company'],
      });
      if (customer?.company) {
        contact = {
          name: customer.company.name?.trim() || 'Korxona',
          phone:
            customer.company.customerPhone?.trim() ||
            customer.company.phone?.trim() ||
            null,
          address: customer.company.address,
        };
      }
    }

    if (!contact) {
      await this.api.sendMessage(
        chatId,
        COPY.companyContactCard('Korxona'),
        { replyMarkup: this.api.customerReplyKeyboard() },
      );
      return;
    }

    await this.api.sendMessage(
      chatId,
      COPY.companyContactCard(contact.name, {
        phone: contact.phone,
        address: contact.address,
      }),
      { replyMarkup: this.api.customerReplyKeyboard() },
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
    const runtime = getTelegramBotRuntime();
    const customer = await this.customerRepo.findOne({
      where: { telegramChatId: chatId },
      relations: ['company'],
    });
    let helpOpts:
      | {
          companyName?: string | null;
          companyPhone?: string | null;
          companyAddress?: string | null;
        }
      | undefined;
    if (isCompanyBotRuntime() && runtime?.companyId) {
      const contact = await this.resolveCompanyBotContact(runtime.companyId);
      helpOpts = {
        companyName: contact.name,
        companyPhone: contact.phone,
        companyAddress: contact.address,
      };
    } else if (customer?.company) {
      helpOpts = {
        companyName: customer.company.name,
        companyPhone:
          customer.company.customerPhone?.trim() ||
          customer.company.phone?.trim() ||
          null,
        companyAddress: customer.company.address,
      };
    }
    await this.api.sendMessage(
      chatId,
      COPY.customerHelp(Boolean(customer), helpOpts),
      {
        replyMarkup: customer
          ? this.api.customerReplyKeyboard()
          : this.api.contactKeyboard(),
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
      await this.api.sendMessage(chatId, COPY.needCustomerLink(), {
        replyMarkup: this.api.contactKeyboard(),
      });
      return;
    }

    const arg = text
      .replace(/^\/buyurtmalar?\s*/i, '')
      .replace(new RegExp(`^📦\\s*${BTN.MY_ORDERS}$`), '')
      .trim();
    const num = parseInt(arg.replace(/\D/g, ''), 10);
    if (Number.isFinite(num) && num > 0 && arg) {
      await this.replyCustomerOrderDetail(chatId, customer, num);
      return;
    }

    const orders = await this.orderRepo.find({
      where: { companyId: customer.companyId, customerId: customer.id },
      relations: ['items', 'items.service', 'customer'],
      order: { orderNumber: 'DESC' },
      take: 8,
    });

    if (orders.length === 0) {
      await this.api.sendMessage(chatId, COPY.customerOrdersEmpty(), {
        replyMarkup: this.api.customerReplyKeyboard(),
      });
      return;
    }

    if (orders.length === 1) {
      await this.api.sendMessage(
        chatId,
        formatCustomerOrderDetail(orders[0]),
        { replyMarkup: this.api.customerReplyKeyboard() },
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
    await this.api.sendMessage(chatId, COPY.customerOrdersList(lines), {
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
      await this.api.sendMessage(chatId, COPY.customerOrderNotFound(orderNumber), {
        replyMarkup: this.api.customerReplyKeyboard(),
      });
      return;
    }
    await this.api.sendMessage(chatId, formatCustomerOrderDetail(order), {
      replyMarkup: this.api.customerReplyKeyboard(),
    });
  }

  private async handleContact(
    chatId: string,
    rawPhone: string,
    meta?: { username?: string | null; linkedPhone?: string | null },
  ): Promise<void> {
    const phone = normalizeUzPhone(rawPhone);
    if (!phone) {
      await this.api.sendMessage(chatId, COPY.phoneInvalid());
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
        await this.api.sendMessage(
          chatId,
          COPY.phoneNotFound(phone, {
            companyName: contact.name,
            companyPhone: contact.phone,
            companyAddress: contact.address,
          }),
          {
            replyMarkup: this.api.removeKeyboard(),
          },
        );
        await this.sessions.clear(chatId);
        return;
      }
      await this.linkCustomer(chatId, customers[0], linkMeta);
      return;
    }

    const customers = await this.findCustomersByPhoneDigits(phone);
    if (customers.length === 0) {
      await this.api.sendMessage(chatId, COPY.phoneNotFound(phone), {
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
      await this.api.sendMessage(chatId, COPY.useCompanyBotsList(lines), {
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
    await this.api.sendMessage(chatId, COPY.keyboardClosed(), {
      replyMarkup: this.api.removeKeyboard(),
    });
    await this.api.sendMessage(chatId, COPY.pickCompany(), {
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
        COPY.useCompanyBot(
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
      await this.api.sendMessage(chatId, COPY.customerWrongCompany());
      return;
    }

    const taken = await this.customerRepo.findOne({
      where: { telegramChatId: chatId },
    });
    if (taken && taken.id !== customer.id) {
      await this.api.sendMessage(chatId, COPY.accountTaken());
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

    await this.api.sendMessage(
      chatId,
      COPY.customerLinked(customer.fullName, companyName),
      { replyMarkup: this.api.customerReplyKeyboard() },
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
        await this.api.sendMessage(chatId, COPY.customerMissing());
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
        await this.api.sendMessage(chatId, COPY.needCustomerLink(), {
          replyMarkup: this.api.contactKeyboard(),
        });
        return;
      }
      if (!Number.isFinite(orderNumber) || orderNumber <= 0) {
        await this.api.sendMessage(chatId, COPY.customerOrdersEmpty(), {
          replyMarkup: this.api.customerReplyKeyboard(),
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
      await this.api.sendMessage(chatId, COPY.locationSavedCustomer(), {
        replyMarkup: this.api.customerReplyKeyboard(),
      });
      return;
    }

    await this.api.sendMessage(chatId, COPY.needLink());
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
