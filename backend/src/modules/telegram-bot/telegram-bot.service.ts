import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, In, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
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
import { TelegramCustomerBotService } from './telegram-customer-bot.service';
import { COPY, BTN } from './telegram-copy';
import { isCompanyBotRuntime } from './telegram-bot-context';
import { statusLabel } from './telegram-order-format';
import { STAFF_LOCATION_ROLES, staffBotCaps } from './telegram-role';
import { CUSTOMER_BOT_COMMANDS } from './telegram-customer-copy';
import { TelegramCustomerFlowService } from './telegram-customer-flow.service';
import {
  BotLocale,
  localeFromTelegram,
  withBotLocale,
} from './telegram-locale';
import {
  findCustomersByPhone,
  recordCustomerLocation,
} from './telegram-customer-lookup';
import {
  normalizeUzPhone,
  TgCallbackQuery,
  TgMessage,
  TgUpdate,
} from './telegram.types';
import { AiAssistantService } from '../ai-assistant/ai-assistant.service';
import { AskAssistantDto } from '../ai-assistant/dto/ask-assistant.dto';
import {
  describeProposalUz,
  type AssistantActionProposal,
} from '../ai-assistant/actions/assistant-actions';
import { AssistantActionService } from '../ai-assistant/actions/assistant-action.service';
import type { AuthUser } from '../../common/interfaces/auth.interface';

const SESSION = {
  AWAIT_STAFF_LOCATION: 'await_staff_location',
  AWAIT_STAFF_CUSTOMER: 'await_staff_customer',
  AWAIT_STAFF_CUSTOMER_PICK: 'await_staff_customer_pick',
  AWAIT_ORDER_STATUS: 'await_order_status',
  AWAIT_MIJOZ_QUERY: 'await_mijoz_query',
  /** AI action taklifi kutilmoqda (tokenlar payload'da, inline tugma orqali). */
  AI_ACTION_PENDING: 'ai_action_pending',
} as const;

/**
 * Telegram botlarining kirish nuqtasi va PLATFORMA (Cleanet) boti.
 *
 * Ikki bot — ikki xil auditoriya, aralashmaydi:
 * - **Platforma boti — faqat XODIMLAR**: bildirishnomalar, buyurtma holati,
 *   mijoz qidirish, lokatsiya, joyida yuvish navbati. Mijoz bu yerda
 *   ishlamaydi; xodim bo'lmagan odamga «korxonangiz botiga yozing» deyiladi.
 * - **Korxona boti — faqat MIJOZLAR** (`TelegramCustomerBotService`).
 *
 * Ilgari platforma boti mijozga ham xizmat qilardi: `/start` avval mijozni,
 * keyin xodimni qidirardi va bir odam ham xodim, ham mijoz bo'lsa (super
 * admin o'z korxonasining botini sinab ko'rganda) chalkashlik chiqardi.
 * Platforma botida yangi mijoz esa umuman buyurtma bera olmasdi — bot
 * qaysi korxonaga yozilayotganini bilmaydi. Endi har korxona mijozlari bilan
 * faqat O'Z boti orqali ishlaydi. Guard: `telegram-bot-split.spec.ts`.
 */
@Injectable()
export class TelegramBotService {
  private readonly logger = new Logger(TelegramBotService.name);

  constructor(
    private readonly api: TelegramApiService,
    private readonly sessions: TelegramSessionService,
    private readonly links: TelegramLinkService,
    private readonly onSiteTasks: TelegramOnSiteTasksService,
    private readonly flow: TelegramCustomerFlowService,
    private readonly customerBot: TelegramCustomerBotService,
    private readonly assistant: AiAssistantService,
    private readonly actions: AssistantActionService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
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
      const customerBot = isCompanyBotRuntime();
      const locale = chat
        ? await this.resolveLocale(chat, customerBot, from?.language_code)
        : 'uz';
      await withBotLocale(locale, async () => {
        const message = update.message ?? update.edited_message;
        if (customerBot) {
          if (update.callback_query) {
            await this.customerBot.handleCallback(update.callback_query);
          } else if (message) {
            await this.customerBot.handleMessage(message);
          }
          return;
        }
        if (update.callback_query) {
          await this.handleCallback(update.callback_query);
        } else if (message) {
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
   * Mijoz botida: avval tanlangani, aks holda Telegram ilovasining tili.
   * Platforma boti — xodimlar uchun va xodim matni faqat o'zbekcha.
   */
  private async resolveLocale(
    chatId: string,
    customerBot: boolean,
    languageCode?: string,
  ): Promise<BotLocale> {
    if (!customerBot) return 'uz';
    const stored = await this.flow.storedLocale(chatId);
    return stored ?? localeFromTelegram(languageCode);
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
      { command: 'status', description: 'Buyurtma holati' },
      { command: 'mijoz', description: 'Mijoz qidirish' },
      { command: 'navbat', description: 'Joyida ochiq navbat (yuvuvchi)' },
      { command: 'vazifalar', description: 'Joyida mening vazifalarim' },
      { command: 'bekor', description: 'Joriy amalni bekor qilish' },
    ]);
  }

  // ─── Platforma boti: faqat xodim ────────────────────────────────────

  private async handleMessage(message: TgMessage): Promise<void> {
    const chatId = String(message.chat.id);
    const text = message.text?.trim() ?? '';
    const tgUsername = message.from?.username ?? null;

    if (text.startsWith('/start')) {
      await this.handleStart(chatId, text, tgUsername);
      return;
    }

    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.platformNotStaff());
      return;
    }
    if (tgUsername) await this.refreshStaffUsername(staff, tgUsername);

    // Ovozli xabar → STT (transcribe) → matn → AI oqimi. Matnsiz media.
    if (message.voice) {
      await this.handleVoiceMessage(chatId, message, staff);
      return;
    }

    if (text === '/yordam' || text === '/help' || text === `📖 ${BTN.HELP}`) {
      await this.api.sendMessage(
        chatId,
        COPY.staffHelp(staff.role, staff.company?.name),
        { replyMarkup: this.staffKeyboard(staff) },
      );
      return;
    }
    if (text === '/bekor' || text === `↩️ ${BTN.CANCEL}`) {
      await this.sessions.clear(chatId);
      await this.api.sendMessage(chatId, COPY.cancelled(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    if (text.startsWith('/status') || text === `📦 ${BTN.STATUS}`) {
      await this.handleStatusCommand(chatId, text);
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
    if (text === '/navbat' || text === `📋 ${BTN.ON_SITE_POOL}`) {
      await this.handleOnSitePool(chatId);
      return;
    }
    if (text === '/vazifalar' || text === `🧺 ${BTN.ON_SITE_MY_TASKS}`) {
      await this.handleOnSiteMyTasks(chatId);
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
    if (session?.state === SESSION.AWAIT_STAFF_CUSTOMER && text) {
      await this.searchAndOfferCustomers(chatId, text, session.payload);
      return;
    }
    if (session?.state === SESSION.AWAIT_ORDER_STATUS && text) {
      await this.replyOrderStatus(chatId, text);
      return;
    }
    if (session?.state === SESSION.AWAIT_MIJOZ_QUERY && text) {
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

    // Erkin matn (buyruq/sessiya emas) → AI yordamchi. Xodim botida matn
    // faqat o'zbekcha; `ask` oqimi intent ni o'zi aniqlaydi (tool/action).
    if (text) {
      await this.handleAiChat(chatId, text, staff);
      return;
    }

    await this.api.sendMessage(chatId, COPY.unknown(), {
      replyMarkup: this.staffKeyboard(staff),
    });
  }

  /**
   * Erkin matn → AI yordamchi `ask` oqimi. Javob matni chatga yuboriladi;
   * action takliflari (P1 keyingi qadam) inline tugma bilan qaytariladi.
   * Xodim `User` dan `AuthUser` quriladi (rol/huquq servisda qayta tekshiriladi).
   */
  private async handleAiChat(
    chatId: string,
    text: string,
    staff: User,
  ): Promise<void> {
    const authUser: AuthUser = {
      userId: staff.id,
      sub: staff.id,
      companyId: staff.companyId,
      role: staff.role,
      fullName: staff.fullName,
    };
    const dto = new AskAssistantDto();
    dto.message = text.slice(0, 1000);
    dto.locale = 'uz';
    try {
      const result = await this.assistant.ask(dto, authUser);
      // Telegram matn chegarasi 4096 — xavfsiz zaxira bilan kesamiz.
      await this.api.sendMessage(chatId, (result.answer ?? '').slice(0, 3500));
      // Action taklifi bo'lsa — tokenlarni session'saqlab, inline tugma
      // beramiz (callback_data 64 bayt — JWT sig'mas, shuning uchun indeks).
      // `ask` qaytish tipi union (keshda `actions` yo'q) — shuning uchun cast.
      const actions: AssistantActionProposal[] =
        (result as { actions?: AssistantActionProposal[] }).actions ?? [];
      if (actions.length) {
        await this.sessions.set(chatId, SESSION.AI_ACTION_PENDING, {
          actions: actions.map((a) => ({ token: a.token, type: a.type })),
        });
        const rows: Array<Array<{ text: string; callback_data: string }>> =
          actions.map((a, i) => [
            {
              text: describeProposalUz(a).slice(0, 40),
              callback_data: `aiact:c:${i}`,
            },
          ]);
        rows.push([{ text: '❌ Bekor qilish', callback_data: 'aiact:x' }]);
        await this.api.sendMessage(chatId, 'Amalni tasdiqlang:', {
          replyMarkup: { inline_keyboard: rows },
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'AI javob bera olmadi.';
      await this.api.sendMessage(chatId, `⚠️ ${msg}`.slice(0, 3500), {
        replyMarkup: this.staffKeyboard(staff),
      });
    }
  }

  /**
   * Ovozli xabar → CDN dan yuklab olish (`getFile`) → STT (`transcribe`) →
   * matn → `handleAiChat` (ask oqimi). Telegram ovozi odatda OGG/Opus;
   * mime_type xabardan olinadi. STT o'chiq bo'lsa — xato matni chatga.
   */
  private async handleVoiceMessage(
    chatId: string,
    message: TgMessage,
    staff: User,
  ): Promise<void> {
    const voice = message.voice as
      | { file_id?: string; mime_type?: string }
      | undefined;
    const fileId = voice?.file_id;
    if (!fileId) return;
    const filePath = await this.api.getFilePath(fileId);
    if (!filePath) {
      await this.api.sendMessage(chatId, '⚠️ Ovozli fayl topilmadi.');
      return;
    }
    const buffer = await this.api.downloadFile(filePath);
    if (!buffer?.length) {
      await this.api.sendMessage(chatId, '⚠️ Ovozli fayl yuklanmadi.');
      return;
    }
    const authUser: AuthUser = {
      userId: staff.id,
      sub: staff.id,
      companyId: staff.companyId,
      role: staff.role,
      fullName: staff.fullName,
    };
    try {
      // STT faqat buffer/size/mimetype/originalname ni ishlatadi — qisman
      // Multer.File (Telegram voice uchun qo'lda qurilgan).
      const pseudo = {
        fieldname: 'audio',
        originalname: 'voice.ogg',
        encoding: '7bit',
        mimetype: voice?.mime_type || 'audio/ogg',
        size: buffer.length,
        buffer,
      } as unknown as Express.Multer.File;
      const result = await this.assistant.transcribe(pseudo, 'uz', authUser);
      if (result.text) {
        await this.handleAiChat(chatId, result.text, staff);
      } else {
        await this.api.sendMessage(chatId, '⚠️ Ovoz matnga aylantirilmadi.');
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Ovozni qayta ishlashda xato.';
      await this.api.sendMessage(chatId, `⚠️ ${msg}`.slice(0, 3500));
    }
  }

  /**
   * AI action tasdiq/bekor (inline tugma callback'i). Token session'da
   * (`AI_ACTION_PENDING`) saqlanadi — `callback_data` 64 bayt cheklovi JWT
   * sig'masligi uchun indeks ishlatiladi. `confirm` huquqni va bir martalik
   * `jti` ni servisda o'zi qayta tekshiradi; muvaffaqiyatsizlik exception.
   */
  private async handleAiActionCallback(
    chatId: string,
    data: string,
    staff: User,
  ): Promise<void> {
    const authUser: AuthUser = {
      userId: staff.id,
      sub: staff.id,
      companyId: staff.companyId,
      role: staff.role,
      fullName: staff.fullName,
    };
    const session = await this.sessions.get(chatId);
    if (!session || session.state !== SESSION.AI_ACTION_PENDING) {
      await this.api.sendMessage(chatId, COPY.sessionExpired());
      return;
    }
    if (data === 'aiact:x') {
      await this.sessions.clear(chatId);
      await this.api.sendMessage(chatId, 'Bekor qilindi.', {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
    const idx = Number(data.slice('aiact:c:'.length));
    const actions = (session.payload?.actions ?? []) as Array<{
      token: string;
      type: string;
    }>;
    const action = actions[idx];
    if (!action) {
      await this.api.sendMessage(
        chatId,
        'Taklif eskirgan — savolni qayta yuboring.',
      );
      await this.sessions.clear(chatId);
      return;
    }
    try {
      await this.actions.confirm(action.token, authUser);
      await this.api.sendMessage(chatId, '✅ Bajarildi', {
        replyMarkup: this.staffKeyboard(staff),
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Amalni bajarib bo‘lmadi.';
      await this.api.sendMessage(chatId, `⚠️ ${msg}`.slice(0, 3500), {
        replyMarkup: this.staffKeyboard(staff),
      });
    }
    await this.sessions.clear(chatId);
  }

  /** `/start staff_<token>` — xodimni bog'lash; bog'langan xodimga salom. */
  private async handleStart(
    chatId: string,
    text: string,
    telegramUsername?: string | null,
  ): Promise<void> {
    const payload = text.split(/\s+/)[1] ?? '';
    if (payload.startsWith('staff_')) {
      const result = await this.links.consumeStaffToken(
        payload.slice('staff_'.length),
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

    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.platformNotStaff(), {
        replyMarkup: this.api.removeKeyboard(),
      });
      return;
    }
    await this.api.sendMessage(
      chatId,
      COPY.staffWelcome(staff.fullName, staff.role, staff.company?.name),
      { replyMarkup: this.staffKeyboard(staff) },
    );
  }

  private async refreshStaffUsername(staff: User, username: string) {
    const clean = username.replace(/^@/, '').trim();
    if (!clean || staff.telegramUsername === clean) return;
    await this.userRepo.update({ id: staff.id }, { telegramUsername: clean });
  }

  private async handleCallback(cb: TgCallbackQuery): Promise<void> {
    const chatId = String(cb.message?.chat.id ?? cb.from.id);
    const data = cb.data ?? '';
    await this.api.answerCallbackQuery(cb.id, '✅');

    const staff = await this.findStaff(chatId);
    if (!staff) {
      await this.api.sendMessage(chatId, COPY.platformNotStaff());
      return;
    }

    // AI action tasdiq/bekor (token session'da, callback_data — indeks).
    if (data.startsWith('aiact:')) {
      await this.handleAiActionCallback(chatId, data, staff);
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
      await this.sendStaffCustomerCurrentLocation(
        chatId,
        data.slice('view_loc:'.length),
      );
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

  /** Xodim mijoz lokatsiyasini yuboradi (o'zi turgan joy — mijoz manzili). */
  private async handleLocation(
    chatId: string,
    lat: number,
    lng: number,
  ): Promise<void> {
    const staff = await this.findStaff(chatId);
    if (!staff || !STAFF_LOCATION_ROLES.includes(staff.role)) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.staffKeyboard(staff),
      });
      return;
    }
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
  }

  private async handleStaffLocationStart(chatId: string): Promise<void> {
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

  private async handleStatusCommand(
    chatId: string,
    text: string,
  ): Promise<void> {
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

  private async handleStaffCustomerSearchCommand(
    chatId: string,
    text: string,
  ): Promise<void> {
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
      customers = await findCustomersByPhone(this.customerRepo, phone, companyId);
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

    await recordCustomerLocation(
      this.customerRepo,
      this.locationAuditRepo,
      customer,
      lat,
      lng,
      CustomerLocationSource.TELEGRAM_STAFF,
      staff.id,
      {
        fieldActor:
          staff.role === UserRole.DRIVER ||
          staff.role === UserRole.ON_SITE_WASHER,
      },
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
