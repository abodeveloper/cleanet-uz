import {
  PROMO_OPT_IN_CALLBACK,
  PROMO_OPT_OUT_CALLBACK,
} from '../announcements/announcement-rules';
import {
  consumeKabinetContactIntent,
  consumeKabinetPhoneChangeIntent,
} from './kabinet-contact-intent';
import { CustomerProfileService } from './customer-profile.service';
import { CustomerBotRequestService } from './customer-bot-request.service';
import { TelegramChatService } from './telegram-chat.service';
import {
  AI_CALLBACK_PREFIX,
  CustomerBotAiReplyService,
} from './customer-bot-ai-reply.service';
import {
  campaignCodeFromStart,
  recordCampaignVisit,
} from '../marketing/marketing-attribution';
import {
  recordReferralVisit,
  referralCodeFromStart,
} from '../promotions/referral-rule';
import { adoptTelegramName } from './customer-name';
import { resolveLocalUploadPath } from '../../common/utils/upload-files.util';
import { withPendingWaiver, withPendingWaivers } from './customer-balance';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { OrderLifecycleStatus, OrderType } from '../../common/enums';
import { customerLeadDays } from '../../common/utils/promise-deadline.util';
import { tripIsFree, visitIsFree } from '../customer-bot-ai/price-list';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  type AiOrderPrefill,
  saysPassedOn,
  leadNeedOf,
} from '../customer-bot-ai/customer-bot-ai-rules';
import { photoChatText } from '../customer-bot-ai/customer-photo-rules';
import { chatMediaOf, type ChatMedia } from './telegram-media-view';
import {
  mediaChatText,
  mediaKindOf,
  voiceChatText,
  type TgMediaKind,
  type VoiceMiss,
} from './telegram-media';
import {
  CustomerLocationSource,
  CustomerLocationUpdate,
} from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { Service } from '../../entities/service.entity';
import { PortfolioItem } from '../../entities/portfolio-item.entity';
import { esc } from './telegram-copy';
import {
  TelegramApiService,
  type TelegramInlineButton,
} from './telegram-api.service';
import { CUSTOMER_APP_MENU_TEXT } from '../companies/company-telegram.util';
import { pricesHintText } from './button-hints';
import {
  kabinetButton,
  kabinetOn,
  kabinetUrl,
  type KabinetPlace,
} from './kabinet-links';
import {
  localizedService,
  SERVICE_ITEM_KINDS,
  serviceItemKind,
} from '../../common/settings/service-catalog';
import {
  CustomerPayLinkService,
  PAY_REQUEST_CALLBACK_PREFIX,
} from './customer-pay-link.service';
import { getTelegramBotRuntime } from './telegram-bot-context';
import {
  cbtn,
  ContactBits,
  CUSTOMER_COPY,
  customerKeyboard,
  languageInlineRows,
  matchCustomerButton,
  prospectKeyboard,
  RATE_CALLBACK_PREFIX,
  PROMO_SMS_CALLBACK_PREFIX,
  RATE_COMMENT_CALLBACK_PREFIX,
  RATE_ITEM_CALLBACK_PREFIX,
  COMPLAINT_CALLBACK_PREFIX,
  COMPLAINT_PICK_CALLBACK,
  RATE_REASON_CALLBACK_PREFIX,
  REQUEST_CANCEL_REASON_PREFIX,
  contactOnlyKeyboard,
  type CustomerButton,
} from './telegram-customer-copy';
import {
  isFlowState,
  PAY_ALL_CALLBACK_PREFIX,
  TelegramCustomerFlowService,
} from './telegram-customer-flow.service';
import {
  CompanyContact,
  companyMapUrl,
  formatCompanyContact,
  socialButtons,
  formatCustomerAccount,
  formatServiceCatalog,
  companyContactOf,
  companyTexts,
} from './telegram-customer-format';
import {
  findCustomersByPhone,
  movedElsewhere,
  pickCustomerToLink,
  recordCustomerLocation,
} from './telegram-customer-lookup';
import { getBotLocale, L, withBotLocale } from './telegram-locale';
import {
  customerOrderStatus,
  formatBusinessDate,
  formatCustomerOrderButton,
  formatCustomerOrderDetail,
  formatOrderListLine,
} from './telegram-order-format';
import { TelegramSessionService } from './telegram-session.service';
import { normalizeUzPhone, TgCallbackQuery, TgMessage } from './telegram.types';
import {
  KabinetWebLoginService,
  tgLoginNonceFromStart,
} from './kabinet-web-login.service';

/** Eski pastki menyu tugmalari — endi Kabinetda. */
const MOVED_BUTTONS = new Set<CustomerButton>([
  'ORDER',
  'MY_ORDERS',
  'ACCOUNT',
  'PRICES',
  'CONTACT',
]);

/** Albomda shuncha ish — qolgani Mini App'da. */
const WORKS_IN_ALBUM = 5;

const AWAIT_CUSTOMER_CONTACT = 'await_customer_contact';
/** AI suhbatida rozi bo'lgan odamdan raqam kutilmoqda; `payload.order` — qoralama. */
const AI_ORDER_CONTACT = 'ai_order_contact';

/**
 * KORXONA mijoz boti — faqat mijoz bilan ishlaydi.
 *
 * Bu yerda xodim TANILMAYDI va tanilmasligi kerak: korxona botida super
 * admin ham, rahbar ham, kassir ham oddiy mijoz. Ilgari bitta servis ikkala
 * botni xizmat qilardi va «Yordam» / «Bekor qilish» chatni xodimlar
 * jadvalidan ham qidirardi — mijoz sifatida yozgan xodimga to'satdan xodim
 * menyusi chiqardi. Xodim ishi faqat platforma botida
 * (`TelegramBotService`). Guard: `telegram-bot-split.spec.ts`.
 *
 * Har so'rov AYNAN shu bot korxonasi doirasida: bitta Telegram akkaunt bir
 * necha korxonaning mijozi bo'lishi mumkin (har birida o'z mijoz yozuvi,
 * indeks `(company_id, telegram_chat_id)`).
 */
/** «Narxlar» ostidagi «Ishlarimiz» tugmasi (menyuda yo'q). */
const WORKS_CALLBACK = 'works';

@Injectable()
export class TelegramCustomerBotService {
  /**
   * Chat bo'yicha AI javobi ketma-ket: mijoz «salom», «gilam qancha?» deb
   * ikki xabar yozsa ilgari ikkita parallel javob (va ba'zan ikkita karta)
   * ketardi. Javob tayyorlanayotganda kelgan xabar yozishmaga tushadi va
   * javobdan keyin BITTA yangi javob ularning hammasiga beriladi.
   */
  private readonly aiBusy = new Set<string>();
  private readonly aiAgain = new Set<string>();

  /** Yangi menyusi qo'yilgan suhbatlar (`openKabinetMenu`). */
  private readonly menuReady = new Set<string>();

  constructor(
    private readonly api: TelegramApiService,
    private readonly sessions: TelegramSessionService,
    private readonly flow: TelegramCustomerFlowService,
    private readonly payLinks: CustomerPayLinkService,
    private readonly ai: CustomerBotAiReplyService,
    private readonly chat: TelegramChatService,
    private readonly requests: CustomerBotRequestService,
    private readonly profile: CustomerProfileService,
    private readonly webLogins: KabinetWebLoginService,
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
    @InjectRepository(PortfolioItem)
    private readonly portfolioRepo: Repository<PortfolioItem>,
  ) {}

  /** Webhook korxona boti uchun ochadi — runtime'da korxona doim bor. */
  private companyId(): string {
    const companyId = getTelegramBotRuntime()?.companyId;
    if (!companyId) {
      throw new Error('Mijoz boti korxona kontekstisiz chaqirildi');
    }
    return companyId;
  }

  // ─── Xabar ──────────────────────────────────────────────────────────

  async handleMessage(message: TgMessage): Promise<void> {
    const chatId = String(message.chat.id);
    const text = message.text?.trim() ?? '';
    const tgUsername = message.from?.username ?? null;

    if (tgUsername) await this.refreshUsername(chatId, tgUsername);

    // Tugmalar ikkala tilda taniladi (`matchCustomerButton`).
    const button = matchCustomerButton(text);

    // Kabinetdagi «Asosiy raqamni almashtirish» — ulangan mijoz.
    if (
      message.contact &&
      consumeKabinetPhoneChangeIntent(this.companyId(), chatId)
    ) {
      await this.changePhoneFromKabinet(chatId, message);
      return;
    }

    // Brauzerdagi Kabinetga Telegram orqali kirish: chipta ochiq bo'lsa
    // ulashilgan raqam shunga — chat ulanadi (yangi odam — karta ochiladi)
    // va chipta tayyor bo'ladi, brauzer sessiya oladi.
    if (
      message.contact &&
      (await this.webLogins.hasPending(this.companyId(), chatId))
    ) {
      if (await this.linkForKabinet(chatId, message, tgUsername)) {
        await this.finishWebLogin(chatId);
      } else {
        // Boshqa odamning kontakti yoki yaroqsiz raqam — o'zinikini so'raymiz.
        await this.api.sendMessage(chatId, CUSTOMER_COPY.webLoginAsk(), {
          replyMarkup: contactOnlyKeyboard(),
        });
      }
      return;
    }

    // Kabinetdagi «Raqamni ulashish» (`requestContact`) — oqim sessiyasidan
    // OLDIN: chatda ochiq qoralama bo'lsa ham kontakt Kabinet uchun ulansin.
    if (
      message.contact &&
      consumeKabinetContactIntent(this.companyId(), chatId) &&
      (await this.linkForKabinet(chatId, message, tgUsername))
    ) {
      return;
    }

    if (text.startsWith('/start')) {
      const webNonce = tgLoginNonceFromStart(text);
      if (webNonce) {
        await this.startWebLogin(chatId, webNonce);
        return;
      }
      // Reklama havolasi (`/start c_<code>`) — kirish yoziladi; keyingi
      // murojaat shu reklamaga bog'lanadi. Yiqilsa salomlashuv to'xtamaydi.
      const code = campaignCodeFromStart(text);
      if (code) {
        await recordCampaignVisit(
          this.customerRepo.manager,
          this.companyId(),
          code,
          chatId,
        ).catch(() => null);
      }
      // «Do'st tavsiyasi» havolasi (`/start r_<kod>`) — faqat yangi odamga
      // taklif xabari; aks holda oddiy salom. Yiqilsa salom to'xtamaydi.
      const refCode = referralCodeFromStart(text);
      const invite = refCode
        ? await recordReferralVisit(this.customerRepo.manager, {
            companyId: this.companyId(),
            code: refCode,
            chatId,
          }).catch(() => null)
        : null;
      await this.handleStart(chatId);
      if (invite) {
        const contact = await this.loadCompanyContact(this.companyId());
        await this.api.sendMessage(
          chatId,
          CUSTOMER_COPY.referralInvite({
            referrer: invite.referrerName,
            company: contact?.name ?? null,
            reward: CUSTOMER_COPY.promoReward(invite.program),
          }),
        );
      }
      return;
    }
    if (text === '/til' || text === '/language' || button === 'LANGUAGE') {
      await this.flow.sendLanguagePicker(chatId);
      return;
    }
    if (text === '/yordam' || text === '/help' || button === 'HELP') {
      await this.sendHelp(chatId);
      return;
    }
    if (text === '/bekor' || button === 'CANCEL') {
      // Baho izohi kutilayotgan bo'lsa — bekor qilish «izohsiz» degani:
      // baho rahbarga baribir yetsin.
      await this.flow.finishPendingRating(chatId);
      await this.flow.dropFlowPanel(chatId);
      await this.sessions.clear(chatId);
      await this.api.sendMessage(chatId, CUSTOMER_COPY.cancelled(), {
        replyMarkup: await this.keyboardFor(chatId),
      });
      return;
    }

    // Ekranda eski pastki menyu qolgan — bir marta yig'amiz (inline tugmali
    // xabar klaviaturani yig'a olmaydi, shuning uchun alohida xabar).
    if (button && kabinetOn() && MOVED_BUTTONS.has(button)) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.menuMoved(), {
        replyMarkup: await this.keyboardFor(chatId),
      });
    }

    // Buyurtma so'rovi / baho izohi oqimi: menyu tugmasi bo'lmagan har
    // qanday xabar (kontakt, lokatsiya, matn) avval oqimga.
    const flowSession = await this.sessions.get(chatId);
    if (
      text &&
      !button &&
      (await this.flow.confirmByText(chatId, text, () =>
        this.keyboardFor(chatId),
      ))
    ) {
      return;
    }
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
      await this.startOrder(chatId);
      return;
    }
    if (text.startsWith('/buyurtma') || button === 'MY_ORDERS') {
      if (!(await this.openKabinet(chatId, 'orders')))
        await this.sendOrders(chatId, text);
      return;
    }
    if (button === 'CONTACT' || text === '/aloqa') {
      await this.sendCompanyContact(chatId);
      return;
    }
    if (button === 'WORKS') {
      await this.sendWorks(chatId);
      return;
    }
    if (button === 'PRICES' || text === '/narxlar') {
      await this.sendServiceCatalog(chatId);
      return;
    }
    if (button === 'ACCOUNT' || text === '/hisob') {
      if (!(await this.openKabinet(chatId, 'account')))
        await this.sendAccount(chatId);
      return;
    }

    // AI suhbatida rozi bo'lgan odam raqamini yubordi — aytganlari bilan
    // so'rov kartasi darhol ochiladi, hech narsa qayta so'ralmaydi.
    if (message.contact && flowSession?.state === AI_ORDER_CONTACT) {
      const order = flowSession.payload?.order as AiOrderPrefill | undefined;
      // Karta suhbat tilida: ruscha yozgan odamning boti o'zbekcha bo'lishi mumkin.
      const locale = flowSession.payload?.locale === 'ru' ? 'ru' : 'uz';
      const show = flowSession.payload?.show;
      const opened =
        (!!order || !!show) &&
        (await withBotLocale(locale, async () => {
          const next = order ? 'order' : 'account';
          if (!(await this.linkForKabinet(chatId, message, tgUsername, next)))
            return false;
          if (!order) {
            if (show === 'account') await this.sendAccount(chatId);
            else await this.sendOrders(chatId, '', true);
            return true;
          }
          await this.flow.startOrderFromAi(
            chatId,
            {
              companyId: this.companyId(),
              customer: await this.findLinked(chatId),
              keyboard: await this.keyboardFor(chatId),
            },
            order,
          );
          return true;
        }));
      if (opened) return;
    }

    // Kabinet bor: raqam ulashgan yangi odam ham darhol ulanadi — chatda ism
    // so'raydigan buyurtma oqimi ochilmaydi (buyurtma Kabinetda).
    if (
      message.contact &&
      kabinetOn() &&
      (await this.linkForKabinet(chatId, message, tgUsername))
    ) {
      return;
    }
    if (message.contact) {
      await this.handleContact(chatId, message.contact.phone_number, {
        username: tgUsername,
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

    // /start dan keyin bot raqam kutadi. Raqamga o'xshamagan matn
    // («gilam qancha?») — savol: «raqam noto'g'ri» o'rniga AI javobi
    // (AI o'chiq bo'lsa — eski «raqam noto'g'ri» yo'li).
    if (flowSession?.state === AWAIT_CUSTOMER_CONTACT && text) {
      const looksLikePhone = text.replace(/\D/g, '').length >= 9;
      if (looksLikePhone || !(await this.flow.aiChatOn(this.companyId()))) {
        await this.handleContact(chatId, text, { username: tgUsername });
        return;
      }
    }

    await this.answerFreeText(
      chatId,
      text,
      mediaKindOf(message),
      message.caption,
      message.from?.first_name,
      message.voice,
      chatMediaOf(message),
    );
  }

  /**
   * Matnsiz media: AI uni tinglay / ko'ra olmaydi — murojaat ochiladi
   * (`leadNeedOf` dagi «odam kerak»), «Operator kerak» belgisi va mas'ulga
   * xabar (`handOff`; belgi allaqachon bo'lsa — oddiy xabar,
   * `notifyOperator`), mijozga esa matn bilan yozishni so'raymiz.
   */
  private async forwardMedia(
    chatId: string,
    media: TgMediaKind,
    mediaText: string,
    customer: Customer | null,
    miss?: VoiceMiss,
  ): Promise<void> {
    const companyId = this.companyId();
    const requestId = await this.chat
      .ensureLead({ companyId, chatId, customer })
      .catch((err: unknown) => {
        new Logger('TelegramCustomerBot').warn(
          `Bot murojaati ochilmadi: ${String(err)}`,
        );
        return null;
      });
    if (requestId) {
      const marked = await this.chat
        .handOff(companyId, requestId, 'operator', mediaText)
        .catch(() => false);
      if (!marked) {
        await this.chat
          .notifyOperator(companyId, requestId, mediaText)
          .catch(() => undefined);
      }
    }
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.mediaForwarded(media, miss),
      {
        replyMarkup: await this.keyboardFor(chatId),
      },
    );
  }

  /**
   * Tugma ham, buyruq ham, oqim ham bo'lmagan erkin matn: korxona AI'ni
   * yoqgan bo'lsa — AI javobi (`CustomerBotAiReplyService`), aks holda
   * yoki AI javob bera olmasa — eski «Tushunmadim».
   */
  private async answerFreeText(
    chatId: string,
    text: string,
    /** Matnsiz media (ovozli xabar, rasm…) — «odam kerak» (`telegram-media.ts`). */
    media: TgMediaKind | null = null,
    caption?: string,
    /** Telegram'dagi ism — AI murojaati uchun (`profileName`). */
    profileName?: string,
    voice?: TgMessage['voice'],
    file: ChatMedia | null = null,
  ): Promise<void> {
    const companyId = this.companyId();
    const customer = text || media ? await this.findLinked(chatId) : null;
    // Ovoz AI'dan OLDIN matnga aylanadi: AI savolni yozishmadan o'qiydi
    // (`aiMemory`). Eshitilgan matn faqat SHU yo'lda — tugma, tasdiq
    // (`confirmByText`) va raqam ulash oqimlariga kirmaydi: noto'g'ri
    // eshitilgan «ha» buyurtma yubormasin.
    const voiced =
      !text && voice
        ? await this.ai.hearVoice({
            companyId,
            chatId,
            customerId: customer?.id ?? null,
            voice,
          })
        : null;
    const heard = voiced && 'heard' in voiced ? voiced.heard : null;
    if (heard) text = heard;
    // Rasm ham shu yo'lda matnga aylanadi: AI javob beradi, operator esa
    // rasmning o'zini yozishmada ko'radi. Ko'rib bo'lmasa — operator yo'li.
    const isImage =
      !!file &&
      !file.tooBig &&
      (file.kind === 'photo' ||
        (file.kind === 'document' &&
          /^image\/(jpeg|png|webp)$/.test(file.mime ?? '')));
    const seen =
      !text && isImage
        ? await this.ai.lookPhoto({
            companyId,
            chatId,
            customerId: customer?.id ?? null,
            fileId: file.fileId,
          })
        : null;
    if (seen) text = photoChatText(seen, caption);
    const mediaText = !text && media ? mediaChatText(media, caption) : null;
    const chatText = heard ? voiceChatText(heard) : text || mediaText;
    // Yozgan odam «Murojaatlar» da ko'rinsin, xabar suhbatga tushsin.
    const logged = chatText
      ? await this.chat
          .inbound({
            companyId,
            chatId,
            text: chatText,
            customer,
            media: file,
          })

          .catch((err: unknown) => {
            new Logger('TelegramCustomerBot').warn(
              `Bot xabari yozilmadi: ${String(err)}`,
            );
            return null;
          })
      : null;
    // Suhbatni operator olib boryapti — AI jim, javobni odam beradi.
    if (logged?.operatorHandles && logged.requestId) {
      const notified = await this.chat.notifyOperator(
        companyId,
        logged.requestId,
        chatText!,
      );
      // Mijoz javobsiz qolmasin: mas'ulga xabar ketgan va u hozir chatda
      // yozishmayotgan bo'lsa — «operatorga yetkazdik» (10 daqiqada bir;
      // suhbatga yozilmaydi — «Javob kutmoqda» dan yashirmasin).
      if (
        notified &&
        !(await this.chat.operatorWroteRecently(logged.requestId))
      ) {
        await this.api.sendMessage(
          chatId,
          CUSTOMER_COPY.forwardedToOperator(),
          {
            replyMarkup: await this.keyboardFor(chatId),
          },
        );
      }
      return;
    }
    if (media && mediaText) {
      await this.forwardMedia(
        chatId,
        media,
        mediaText,
        customer,
        voiced && 'miss' in voiced ? voiced.miss : undefined,
      );
      return;
    }
    if (heard) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.voiceHeard(heard));
    }
    if (!text) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.unknown());
      return;
    }
    const key = `${companyId}:${chatId}`;
    if (this.aiBusy.has(key)) {
      this.aiAgain.add(key);
      return;
    }
    this.aiBusy.add(key);
    try {
      let round = 0;
      do {
        this.aiAgain.delete(key);
        await this.answerWithAi(
          chatId,
          text,
          customer,
          logged?.requestId ?? null,
          round > 0,
          profileName,
        );
      } while (this.aiAgain.has(key) && ++round < 3);
    } finally {
      this.aiBusy.delete(key);
      this.aiAgain.delete(key);
    }
  }

  private async answerWithAi(
    chatId: string,
    text: string,
    customer: Customer | null,
    requestId: string | null,
    onlyPending = false,
    profileName?: string,
  ): Promise<void> {
    const companyId = this.companyId();
    const reply = await this.ai.reply({
      companyId,
      chatId,
      text,
      customer,
      profileName,
      onlyPending,
    });
    // Navbatdagi aylanada javobsiz xabar qolmagan — hech narsa yuborilmaydi.
    if (reply === 'nothing') return;
    // Murojaat faqat kerak bo'lsa — sotuv qiziqishi yoki odam kerak
    // (`leadNeedOf`). AI o'zi hal qilgan xizmat savoli murojaat ochmaydi.
    const need =
      reply && typeof reply === 'object'
        ? leadNeedOf(reply, {
            existingCustomer: reply.existingCustomer,
            question: reply.question,
          })
        : leadNeedOf(reply);
    if (!requestId && need) {
      requestId = await this.chat
        .ensureLead({ companyId, chatId, customer })
        .catch((err: unknown) => {
          new Logger('TelegramCustomerBot').warn(
            `Bot murojaati ochilmadi: ${String(err)}`,
          );
          return null;
        });
      if (requestId && need === 'sales')
        void this.chat
          .notifyAiStarted(companyId, requestId, text)
          .catch(() => undefined);
    }
    // Ochiq murojaatga qo'shimcha ma'lumot / o'zgarish («manzil o'zgardi»,
    // «yana 1 ta ko'rpa») — AI «operatorga yetkazdim» deydi, xabar SHU yerda
    // (mas'ulga, 10 daqiqada bir). Murojaat boshqa kanaldan (qo'ng'iroq,
    // Instagram) bo'lsa ham — `ensureLead` uni shu chatga bog'laydi.
    if (
      requestId &&
      reply &&
      typeof reply === 'object' &&
      reply.hadOpenRequest &&
      (reply.intent === 'order' || saysPassedOn(reply.html))
    ) {
      void this.chat
        .notifyOperator(companyId, requestId, reply.question)
        .catch(() => undefined);
    }
    // AI suhbatni operatorga o'tkazdi — murojaatda belgi, mas'ulga xabar.
    if (requestId && reply && reply !== 'limit' && reply !== 'unavailable') {
      if (reply.intent === 'operator') {
        void this.chat
          .handOff(companyId, requestId, 'operator', reply.question)
          .catch(() => undefined);
      } else {
        void this.chat.clearAiFailure(requestId).catch(() => undefined);
      }
    } else if (requestId && (reply === 'limit' || reply === 'unavailable')) {
      void this.chat
        .handOff(
          companyId,
          requestId,
          reply === 'limit' ? 'limit' : 'failed',
          text,
        )
        .catch(() => undefined);
    }
    if (reply === 'limit' || reply === 'unavailable') {
      // Raqami ulangan mijozda ochiq so'rov bo'lishi mumkin — tugma takror
      // so'rov ochardi; yangi odam esa kutib qolmasin.
      const order =
        kabinetOn() &&
        !customer &&
        (await this.flow.orderingFor(companyId, chatId));
      await this.api.sendMessage(
        chatId,
        reply === 'limit'
          ? CUSTOMER_COPY.aiLimit(order)
          : CUSTOMER_COPY.aiUnavailable(order),
        {
          replyMarkup: order
            ? this.api.inlineKeyboard(this.orderButtonRows())
            : await this.keyboardFor(chatId),
        },
      );
      return;
    }
    if (!reply) {
      // AI o'chiq: xabar operatorga — mijozga «tushunmadim» emas, kim javob
      // berishini aytamiz (murojaat ochilgan bo'lsa).
      if (requestId) {
        await this.chat.notifyOperator(companyId, requestId, text);
        await this.api.sendMessage(
          chatId,
          CUSTOMER_COPY.forwardedToOperator(),
          {
            replyMarkup: await this.keyboardFor(chatId),
          },
        );
        return;
      }
      await this.api.sendMessage(chatId, CUSTOMER_COPY.unknown());
      return;
    }
    await this.chat
      .outboundAi(companyId, chatId, reply.html, reply.readAt)
      .catch(() => undefined);
    // Suhbatdan buyurtma: AI javobi + mavjud tasdiqlash kartasi BITTA
    // xabarda («Yuborish» / «Bekor»). Mijoz bosmaguncha hech narsa ketmaydi.
    if (reply.order) {
      // Tasdiqlash kartasi — AI javobi tilida (ruscha yozgan mijozga ruscha).
      const keyboard = await this.keyboardFor(chatId);
      const customer = await this.findLinked(chatId);
      const order = reply.order;
      await withBotLocale(reply.locale, () =>
        this.flow.startOrderFromAi(
          chatId,
          {
            companyId: this.companyId(),
            customer,
            keyboard,
          },
          order,
          reply.html,
        ),
      );
      return;
    }
    if (reply.guestOrder) {
      await this.sessions.set(chatId, AI_ORDER_CONTACT, {
        order: reply.guestOrder,
        locale: reply.locale,
      });
      await this.api.sendMessage(chatId, reply.html, {
        replyMarkup: withBotLocale(reply.locale, () => contactOnlyKeyboard()),
      });
      return;
    }
    if (reply.askPhone) {
      await this.sessions.set(chatId, AI_ORDER_CONTACT, {
        show: reply.askPhone,
        locale: reply.locale,
      });
      await this.api.sendMessage(chatId, reply.html, {
        replyMarkup: withBotLocale(reply.locale, () => contactOnlyKeyboard()),
      });
      return;
    }
    await this.api.sendMessage(chatId, reply.html, {
      replyMarkup: reply.buttons.length
        ? this.api.inlineKeyboard(reply.buttons)
        : await this.keyboardFor(chatId),
    });
  }

  /** AI javobi ostidagi tugma — MAVJUD bo'limga olib boradi. */
  /**
   * E'lonlardan voz kechish / qayta yoqish — faqat e'lonlar (aksiya,
   * yangilik) to'xtaydi, buyurtma xabarlari kelaveradi. Qaysi e'londan voz
   * kechgani yetkazish qatoriga yoziladi (rahbar natijada ko'radi).
   */
  private async handlePromoOptOut(chatId: string, data: string): Promise<void> {
    const customer = await this.findLinked(chatId);
    if (!customer) return;
    const companyId = this.companyId();
    if (data === PROMO_OPT_IN_CALLBACK) {
      await this.customerRepo.update(
        { id: customer.id, companyId },
        { promoOptOutAt: null },
      );
      await this.api.sendMessage(chatId, CUSTOMER_COPY.promoOptedIn());
      return;
    }
    const announcementId = data.slice(PROMO_OPT_OUT_CALLBACK.length + 1);
    await this.customerRepo.update(
      { id: customer.id, companyId },
      { promoOptOutAt: new Date() },
    );
    if (/^[0-9a-f-]{36}$/i.test(announcementId)) {
      await this.customerRepo.manager.query(
        `UPDATE announcement_deliveries SET opted_out_at = now()
          WHERE announcement_id = $1 AND chat_id = $2 AND company_id = $3 AND opted_out_at IS NULL`,
        [announcementId, chatId, companyId],
      );
    }
    await this.api.sendMessage(chatId, CUSTOMER_COPY.promoOptedOut(), {
      replyMarkup: this.api.inlineKeyboard([
        [
          {
            text: CUSTOMER_COPY.promoOptInButton(),
            callback_data: PROMO_OPT_IN_CALLBACK,
          },
        ],
      ]),
    });
  }

  private async handleAiCallback(chatId: string, data: string): Promise<void> {
    const target = data.slice(AI_CALLBACK_PREFIX.length);
    if (target === 'order') {
      await this.startOrder(chatId);
    } else if (target === 'prices') {
      await this.sendServiceCatalog(chatId);
    } else if (target === 'contact') {
      await this.sendCompanyContact(chatId);
    } else if (target === 'orders') {
      if (!(await this.openKabinet(chatId, 'orders')))
        await this.sendOrders(chatId, '');
    } else if (target === 'account') {
      if (!(await this.openKabinet(chatId, 'account')))
        await this.sendAccount(chatId);
    }
  }

  /** Bo'lim Kabinetda — bitta gap va tugma. Kabinet yo'q bo'lsa `false`. */
  private async openKabinet(
    chatId: string,
    place: KabinetPlace,
  ): Promise<boolean> {
    const button = kabinetButton(this.companyId(), place);
    if (!button) return false;
    // AI yoniq — buyurtmani shu chatga yozib ham bersa bo'ladi.
    const chatOrder =
      place === 'order' && (await this.flow.aiChatOn(this.companyId()));
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.opensInKabinet(place, chatOrder),
      {
        replyMarkup: this.api.inlineKeyboard([[button]]),
      },
    );
    return true;
  }

  /**
   * «Buyurtma berish»: Kabinetdagi bitta forma. Chatdagi bosqichma-bosqich
   * oqim — zaxira (Kabinet yo'q) va buyurtma yopiq paytdagi izoh uchun.
   */
  private async startOrder(chatId: string): Promise<void> {
    if (
      (await this.flow.orderingFor(this.companyId(), chatId)) &&
      (await this.openKabinet(chatId, 'order'))
    ) {
      return;
    }
    await this.flow.startOrder(chatId, {
      companyId: this.companyId(),
      customer: await this.findLinked(chatId),
      keyboard: await this.keyboardFor(chatId),
    });
  }

  // ─── Tugma (inline) ─────────────────────────────────────────────────

  async handleCallback(cb: TgCallbackQuery): Promise<void> {
    const chatId = String(cb.message?.chat.id ?? cb.from.id);
    const data = cb.data ?? '';
    await this.api.answerCallbackQuery(cb.id, '✅');

    if (data === 'lang:uz' || data === 'lang:ru') {
      const locale = data === 'lang:ru' ? 'ru' : 'uz';
      await this.flow.applyLanguage(chatId, locale, () =>
        withBotLocale(locale, () => this.keyboardFor(chatId)),
      );
      return;
    }
    if (
      data.startsWith(`${PROMO_OPT_OUT_CALLBACK}:`) ||
      data === PROMO_OPT_IN_CALLBACK
    ) {
      await this.handlePromoOptOut(chatId, data);
      return;
    }
    if (data === WORKS_CALLBACK) {
      await this.sendWorks(chatId);
      return;
    }
    if (data.startsWith(AI_CALLBACK_PREFIX)) {
      await this.handleAiCallback(chatId, data);
      return;
    }
    if (data.startsWith('adr:')) {
      await this.flow.handleAddressCallback(chatId, data, () =>
        this.keyboardFor(chatId),
      );
      return;
    }
    if (data.startsWith('ord:')) {
      await this.flow.handleOrderCallback(
        chatId,
        data,
        cb.message?.message_id,
        () => this.keyboardFor(chatId),
      );
      return;
    }
    if (data.startsWith(RATE_CALLBACK_PREFIX)) {
      await this.flow.handleRateCallback(
        chatId,
        data,
        await this.findLinked(chatId),
      );
      return;
    }
    if (data.startsWith(RATE_REASON_CALLBACK_PREFIX)) {
      await this.flow.handleRateReasonCallback(
        chatId,
        data,
        await this.findLinked(chatId),
      );
      return;
    }
    if (data.startsWith(RATE_ITEM_CALLBACK_PREFIX)) {
      await this.flow.handleRateItemCallback(
        chatId,
        data,
        await this.findLinked(chatId),
      );
      return;
    }
    if (data.startsWith(COMPLAINT_CALLBACK_PREFIX)) {
      await this.flow.handleComplaintCallback(
        chatId,
        data,
        await this.findLinked(chatId),
      );
      return;
    }
    if (data === COMPLAINT_PICK_CALLBACK) {
      await this.sendComplaintPick(chatId);
      return;
    }
    if (data.startsWith(PROMO_SMS_CALLBACK_PREFIX)) {
      await this.flow.handlePromoSmsCallback(
        chatId,
        cb.message?.message_id ?? null,
        data,
        await this.findLinked(chatId),
      );
      return;
    }
    if (data.startsWith(RATE_COMMENT_CALLBACK_PREFIX)) {
      await this.flow.handleRateCommentCallback(
        chatId,
        data,
        await this.findLinked(chatId),
      );
      return;
    }
    if (data.startsWith(REQUEST_CANCEL_REASON_PREFIX)) {
      await this.flow.handleRequestCancelReason(
        chatId,
        cb.message?.message_id ?? null,
        data,
        await this.findLinked(chatId),
      );
      return;
    }
    if (data.startsWith('req_x:')) {
      await this.flow.handleRequestCancel(
        chatId,
        data.slice('req_x:'.length),
        await this.findLinked(chatId),
        () => this.keyboardFor(chatId),
      );
      return;
    }
    if (data.startsWith(PAY_ALL_CALLBACK_PREFIX)) {
      // Mijoz qismli havola o'rniga butun qoldiqni ATAYLAB tanladi.
      await this.flow.sendPayLink(
        chatId,
        data.slice(PAY_ALL_CALLBACK_PREFIX.length),
        await this.findLinked(chatId),
        { fullBalance: true },
      );
      return;
    }
    if (data.startsWith('pay:')) {
      await this.flow.handlePayCallback(
        chatId,
        data,
        await this.findLinked(chatId),
      );
      return;
    }
    if (data.startsWith(PAY_REQUEST_CALLBACK_PREFIX)) {
      // Xodim yuborgan to'lov so'rovi — AMALDAGI havola beriladi.
      await this.payLinks.handleCustomerTap(
        chatId,
        data.slice(PAY_REQUEST_CALLBACK_PREFIX.length),
        await this.findLinked(chatId),
        this.companyId(),
      );
      return;
    }
    if (data.startsWith('co:')) {
      const customer = await this.findLinked(chatId);
      if (!customer) {
        await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
          replyMarkup: await this.keyboardFor(chatId),
        });
        return;
      }
      const orderNumber = parseInt(data.slice('co:'.length), 10);
      if (!Number.isFinite(orderNumber) || orderNumber <= 0) {
        await this.api.sendMessage(chatId, CUSTOMER_COPY.ordersEmpty(), {
          replyMarkup: await this.keyboardFor(chatId),
        });
        return;
      }
      await this.sendOrderDetail(chatId, customer, orderNumber);
    }
  }

  // ─── /start va bog'lanish ───────────────────────────────────────────

  private async handleStart(chatId: string): Promise<void> {
    const companyId = this.companyId();
    // Birinchi tashrifda tilni eslab qolamiz va almashtirishni taklif
    // qilamiz — ruscha Telegram'li mijozga avtomatik ruscha chiqadi.
    const firstVisit = !(await this.flow.storedLocale(chatId));
    const contact = await this.loadCompanyContact(companyId);
    const settings = await this.flow.settingsFor(companyId);
    const bits = this.contactBits(contact, settings.hours);
    const name = contact?.name ?? L('Korxona', 'Компания');

    // Korxona matni mijoz tilida; shu tilda yozilmagan bo'lsa — standart
    // qator (boshqa tildagi aksiya matnini ko'rsatish chalkashtirardi).
    const intro = settings.welcome[getBotLocale()];
    const works = await this.flow.hasWorks(companyId);
    const ai = await this.flow.aiChatOn(companyId);
    const linkedCustomer = await this.findLinked(chatId);
    if (kabinetOn()) {
      await this.openKabinetMenu(chatId, !firstVisit);
      // Raqam so'ralmaydi — Kabinet o'zi so'raydi; seans ham ochilmaydi
      // (aks holda oddiy savol «raqam noto'g'ri» bo'lib qaytardi).
      const ordering = await this.flow.orderingFor(companyId, chatId);
      await this.sendWelcome(
        chatId,
        CUSTOMER_COPY.welcomeKabinet(name, {
          items: await this.catalogItems(companyId),
          ordering,
          intro,
          ai,
          fullName: linkedCustomer?.fullName,
        }),
        this.api.inlineKeyboard(
          [
            ordering ? kabinetButton(companyId, 'order') : null,
            kabinetButton(companyId, 'prices'),
          ].flatMap((b) => (b ? [[b]] : [])),
        ),
        settings.welcomePhoto,
      );
    } else if (linkedCustomer) {
      await this.sendWelcome(
        chatId,
        CUSTOMER_COPY.alreadyLinked(
          name,
          settings.ordering,
          bits,
          intro,
          ai,
          linkedCustomer.fullName,
        ),
        customerKeyboard({ ordering: settings.ordering, works, ai }),
        settings.welcomePhoto,
      );
    } else {
      await this.sessions.set(chatId, AWAIT_CUSTOMER_CONTACT, null);
      await this.sendWelcome(
        chatId,
        CUSTOMER_COPY.welcome(name, {
          ordering: settings.ordering,
          contact: bits,
          intro,
          ai,
        }),
        prospectKeyboard({ ordering: settings.ordering, works, ai }),
        settings.welcomePhoto,
      );
    }
    if (firstVisit) {
      // Taxmin qilingan tilni eslab qolamiz — aks holda tanlov oynasi
      // mijoz tanlamaguncha har /start da qayta chiqardi.
      await this.flow.saveLocale(chatId, getBotLocale());
      await this.flow.sendLanguagePicker(chatId);
    }
  }

  /**
   * `/start` — yondagi tugma shu suhbatda darhol «Kabinet» bo'ladi va eski
   * pastki menyu yig'iladi. Salomda inline tugmalar bor, bitta xabar esa
   * klaviaturani ham yig'ib, ham inline tugma bera olmaydi: shuning uchun
   * vaqtincha xabar yuborilib, darhol o'chiriladi. Ilgari eski tugmalar
   * mijoz ulardan birini bosmaguncha turardi (egasi, 2026-12-26).
   * Har suhbatga server ishlab turgan davrda bir marta.
   */
  private async openKabinetMenu(
    chatId: string,
    hadMenu: boolean,
  ): Promise<void> {
    const key = `${this.companyId()}:${chatId}`;
    if (this.menuReady.has(key)) return;
    if (this.menuReady.size > 5000) this.menuReady.clear();
    this.menuReady.add(key);
    await this.api
      .setChatMenuButton(
        kabinetUrl(this.companyId()),
        CUSTOMER_APP_MENU_TEXT,
        undefined,
        chatId,
      )
      .catch(() => undefined);
    if (!hadMenu) return;
    const id = await this.api.sendMessageId(
      chatId,
      CUSTOMER_COPY.menuMoved(),
      this.api.removeKeyboard(),
    );
    if (id != null)
      await this.api.deleteMessage(chatId, id).catch(() => undefined);
  }

  /**
   * Salomlashuv: banner bo'lsa rasm + izoh, aks holda oddiy xabar. Rasm
   * yuborilmasa (fayl o'chgan, Telegram rad etdi) matn baribir ketadi —
   * mijoz bo'sh botga tushib qolmasin.
   */
  private async sendWelcome(
    chatId: string,
    text: string,
    replyMarkup: Record<string, unknown>,
    photo: string | null,
  ): Promise<void> {
    const path = resolveLocalUploadPath(photo);
    if (
      path &&
      (await this.api.sendPhoto(chatId, path, text, { replyMarkup }))
    ) {
      return;
    }
    await this.api.sendMessage(chatId, text, { replyMarkup });
  }

  /**
   * Kabinetdan kelgan kontakt: faqat O'Z raqami. Bazada bor — ulanadi,
   * yo'q — odam saqlanadi va ulanadi (chatda «ismingizni yozing» oqimi
   * ochilmaydi: mijoz Kabinetda turibdi). `false` — oddiy yo'l davom etadi.
   */
  /**
   * Asosiy raqam — faqat Telegram tasdiqlagan O'Z kontakti bilan
   * (`CustomerProfileService.changePhone`). Natija chatda aytiladi, Kabinet
   * esa ekranni o'zi yangilaydi.
   */
  private async changePhoneFromKabinet(
    chatId: string,
    message: TgMessage,
  ): Promise<void> {
    const contact = message.contact!;
    if (!message.from || contact.user_id !== message.from.id) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.phoneChangeNotOwn());
      return;
    }
    const customer = await this.findLinked(chatId);
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const res = await this.profile.changePhone(
      customer.companyId,
      customer.id,
      contact.phone_number,
    );
    const phone =
      normalizeUzPhone(contact.phone_number) ?? contact.phone_number;
    await this.api.sendMessage(
      chatId,
      res === 'ok'
        ? CUSTOMER_COPY.phoneChanged(phone)
        : res === 'same'
          ? CUSTOMER_COPY.phoneChangeSame()
          : res === 'taken'
            ? CUSTOMER_COPY.phoneChangeTaken()
            : CUSTOMER_COPY.needLink(),
    );
  }

  /**
   * `/start wl_<nonce>` — brauzer Kabinetga Telegram orqali kirmoqda. Chat
   * ulangan bo'lsa darhol tayyor, aks holda raqam so'raladi.
   */
  private async startWebLogin(chatId: string, nonce: string): Promise<void> {
    const companyId = this.companyId();
    if (!(await this.webLogins.attachChat(companyId, nonce, chatId))) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.webLoginExpired());
      return;
    }
    if (await this.findLinked(chatId)) {
      await this.finishWebLogin(chatId);
      return;
    }
    await this.api.sendMessage(chatId, CUSTOMER_COPY.webLoginAsk(), {
      replyMarkup: contactOnlyKeyboard(),
    });
  }

  private async finishWebLogin(chatId: string): Promise<void> {
    const customer = await this.findLinked(chatId);
    if (!customer) return;
    await this.webLogins.complete(this.companyId(), chatId, customer.id);
    await this.api.sendMessage(chatId, CUSTOMER_COPY.webLoginDone());
  }

  private async linkForKabinet(
    chatId: string,
    message: TgMessage,
    username: string | null,
    /** Ortidan so'rov kartasi yoki so'ragani chiqadi — «Kabinetni oching» emas. */
    next?: 'order' | 'account',
  ): Promise<boolean> {
    const contact = message.contact!;
    if (!message.from || contact.user_id !== message.from.id) return false;
    const phone = normalizeUzPhone(contact.phone_number);
    if (!phone) return false;
    const suggestedName = [message.from.first_name, message.from.last_name]
      .filter(Boolean)
      .join(' ')
      .trim();
    const companyId = this.companyId();
    // Asosiy raqam ustun; qo'shimcha raqam ulangan kartani tortib olmaydi.
    const found = pickCustomerToLink(
      await findCustomersByPhone(this.customerRepo, phone, companyId),
      phone,
      chatId,
    );
    const customer =
      found ??
      (await this.requests.registerFromKabinet({
        companyId,
        chatId,
        phone,
        fullName: suggestedName || null,
        telegramUsername: username?.replace(/^@/, '').trim() || null,
      }));
    if (!customer) return false;
    await this.linkCustomer(chatId, customer, {
      username,
      linkedPhone: phone,
      suggestedName,
      next,
    });
    return true;
  }

  private async handleContact(
    chatId: string,
    rawPhone: string,
    meta: {
      username?: string | null;
      ownContact?: boolean;
      suggestedName?: string;
    },
  ): Promise<void> {
    const phone = normalizeUzPhone(rawPhone);
    if (!phone) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.phoneInvalid());
      return;
    }
    const companyId = this.companyId();
    const target = pickCustomerToLink(
      await findCustomersByPhone(this.customerRepo, phone, companyId),
      phone,
      chatId,
    );
    if (target) {
      await this.linkCustomer(chatId, target, {
        username: meta.username,
        linkedPhone: phone,
        suggestedName: meta.suggestedName,
      });
      return;
    }

    const contact = await this.resolveContact(companyId);
    const { ordering } = await this.flow.settingsFor(companyId);
    // Raqami tasdiqlangan yangi odam — «topilmadi» deb to'xtatmay, darhol
    // buyurtma so'roviga (ism so'raladi). Ilgari u «Buyurtma berish» ni
    // bosib, kontaktni IKKINCHI marta ulashishi kerak edi.
    if (ordering && meta.ownContact) {
      await this.flow.startOrderForNewContact(chatId, {
        companyId,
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
      {
        replyMarkup: prospectKeyboard({
          ordering,
          works: await this.flow.hasWorks(this.companyId()),
          ai: await this.flow.aiChatOn(this.companyId()),
        }),
      },
    );
    await this.sessions.clear(chatId);
  }

  private async linkCustomer(
    chatId: string,
    customer: Customer,
    meta: {
      username?: string | null;
      linkedPhone: string;
      suggestedName?: string;
      next?: 'order' | 'account';
    },
  ): Promise<void> {
    // Band bo'lishi faqat SHU korxona ichida: boshqa korxonada shu odamning
    // o'z mijoz yozuvi bo'lishi normal holat.
    const taken = await this.customerRepo.findOne({
      where: { telegramChatId: chatId, companyId: customer.companyId },
      select: ['id'],
    });
    if (taken && taken.id !== customer.id) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.accountTaken());
      return;
    }

    customer.telegramChatId = chatId;
    const cleanUser = meta.username?.replace(/^@/, '').trim();
    if (cleanUser) customer.telegramUsername = cleanUser;
    customer.telegramLinkedPhone = meta.linkedPhone;
    // Javobsiz qo'ng'iroqdan ismsiz saqlangan odam — Telegram'dagi ismi
    // olinadi, aks holda salomlashuvda raqam turardi.
    adoptTelegramName(customer, meta.suggestedName);
    await this.customerRepo.save(customer);
    await this.sessions.clear(chatId);

    const companyName =
      customer.company?.name ??
      (await this.companyRepo.findOne({ where: { id: customer.companyId } }))
        ?.name ??
      L('Korxona', 'Компания');
    const { ordering } = await this.flow.settingsFor(customer.companyId);
    const ai = await this.flow.aiChatOn(customer.companyId);
    await this.api.sendMessage(
      chatId,
      meta.next
        ? meta.next === 'order'
          ? CUSTOMER_COPY.phoneThanks(customer.fullName)
          : CUSTOMER_COPY.phoneThanksShort(customer.fullName)
        : CUSTOMER_COPY.linked(
            customer.fullName,
            companyName,
            ordering,
            ai,
            await this.isFreshCustomer(customer),
          ),
      {
        replyMarkup: customerKeyboard({
          ordering,
          works: await this.flow.hasWorks(customer.companyId),
          ai,
        }),
      },
    );
  }

  /** @username o'zgargan bo'lsa yangilaydi (faqat shu korxonadagi yozuv). */
  private async refreshUsername(chatId: string, username: string) {
    const clean = username.replace(/^@/, '').trim();
    if (!clean) return;
    await this.customerRepo
      .createQueryBuilder()
      .update(Customer)
      .set({ telegramUsername: clean })
      .where('company_id = :companyId', { companyId: this.companyId() })
      .andWhere('telegram_chat_id = :chatId', { chatId })
      .andWhere('(telegram_username IS NULL OR telegram_username <> :clean)', {
        clean,
      })
      .execute();
  }

  /**
   * Yangi mijoz — bekor qilinmagan buyurtmasi YO'Q. Unga «buyurtmalaringiz
   * va hisobingiz», «qarzingiz yo'q» deyish yolg'on; o'rniga buyurtmaga
   * chaqiriq (Kabinet ham shu qoidadan — `customer-app` `isNew`).
   */
  private async isFreshCustomer(customer: Customer): Promise<boolean> {
    const n = await this.orderRepo.count({
      where: {
        companyId: customer.companyId,
        customerId: customer.id,
        status: Not(OrderLifecycleStatus.CANCELLED),
      },
    });
    return n === 0;
  }

  /** «Buyurtma berish» inline tugmasi (AI tugmasi bilan bir yo'l). */
  private orderButtonRows() {
    const kabinet = kabinetButton(this.companyId(), 'order');
    if (kabinet) return [[kabinet]];
    return [
      [
        {
          text: cbtn('ORDER'),
          callback_data: `${AI_CALLBACK_PREFIX}order`,
          style: 'success' as const,
        },
      ],
    ];
  }

  private async handleLocation(chatId: string, lat: number, lng: number) {
    const customer = await this.findLinked(chatId);
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: await this.linkKeyboard(chatId),
      });
      return;
    }
    const address = await this.flow.placeName({ lat, lng });
    const before = {
      address: customer.address,
      addressDetails: customer.addressDetails,
    };
    const moved = movedElsewhere(customer, { lat, lng });
    await recordCustomerLocation(
      this.customerRepo,
      this.locationAuditRepo,
      customer,
      lat,
      lng,
      CustomerLocationSource.TELEGRAM_CUSTOMER,
      null,
      moved ? { newAddress: address } : {},
    );
    // Operator yozgan eski manzil izsiz yo'qolmasin — nazorat jurnalida.
    if (moved) {
      await this.profile.recordAddressMove(
        customer.companyId,
        customer.id,
        before,
        {
          address,
          addressDetails: null,
        },
      );
    }
    // Kartadagi nuqta (haydovchi uchun) yuqorida yozildi; mijozga esa
    // «Manzillarim» — Kabinet bilan BITTA ro'yxat: nomi so'raladi.
    await this.flow.askAddressLabel(chatId, {
      companyId: customer.companyId,
      customerId: customer.id,
      lat,
      lng,
      address,
    });
  }

  // ─── Menyu ──────────────────────────────────────────────────────────

  private async sendHelp(chatId: string): Promise<void> {
    const companyId = this.companyId();
    const customer = await this.findLinked(chatId);
    const contact = await this.resolveContact(companyId);
    const { ordering } = await this.flow.settingsFor(companyId);
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.help(Boolean(customer), {
        companyName: contact.name,
        ordering,
        contact,
        ai: await this.flow.aiChatOn(companyId),
      }),
      // Menyuda til tugmasi yo'q (qatorni siqardi) — u shu yerda.
      { replyMarkup: this.api.inlineKeyboard(languageInlineRows()) },
    );
  }

  private async sendCompanyContact(chatId: string): Promise<void> {
    const contact = await this.loadCompanyContact(this.companyId());
    const keyboard = await this.keyboardFor(chatId);
    if (!contact) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: keyboard,
      });
      return;
    }
    // «Hozir ochiq» — bayram va sex kalendarini ham biladigan BITTA
    // qoidadan (`customerSchedule`), AI va so'rov xabari bilan bir xil.
    const schedule = await this.flow.scheduleFor(this.companyId());
    const text = formatCompanyContact(contact, schedule.openNow);
    // Ijtimoiy tarmoqlar va xarita — URL tugmalari (qatorda ko'pi bilan 2).
    const social = socialButtons(contact);
    const links = Array.from({ length: Math.ceil(social.length / 2) }, (_, i) =>
      social.slice(i * 2, i * 2 + 2),
    );
    const rows = [
      ...links,
      ...(contact.location
        ? [
            [
              {
                text: L('🗺 Xaritada ochish', '🗺 Открыть карту'),
                url: companyMapUrl(contact.location),
              },
            ],
          ]
        : []),
    ];
    if (rows.length) {
      // Inline tugma bilan klaviatura bitta xabarda bo'lolmaydi: menyu
      // allaqachon ekranda, karta esa havola tugmalari bilan.
      await this.api.sendMessage(chatId, text, {
        replyMarkup: this.api.inlineKeyboard(rows),
      });
      if (contact.location) {
        await this.api.sendLocation(
          chatId,
          contact.location.lat,
          contact.location.lng,
        );
      }
      return;
    }
    await this.api.sendMessage(chatId, text, { replyMarkup: keyboard });
  }

  /**
   * «🖼 Ishlarimiz» — so'nggi ishlar albom bo'lib (har biri «OLDIN | KEYIN»
   * birlashtirilgan rasm: chatda ikki alohida rasm uzilib qolardi), ostida
   * hammasini Mini App'da ko'rish tugmasi.
   */
  private async sendWorks(chatId: string): Promise<void> {
    const companyId = this.companyId();
    const keyboard = await this.keyboardFor(chatId);
    const [works, total] = await this.portfolioRepo.findAndCount({
      where: { companyId, published: true },
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
      take: WORKS_IN_ALBUM,
    });
    const photos = works
      .map((w) => ({
        filePath: resolveLocalUploadPath(w.combinedPhoto ?? w.afterPhoto),
        caption: w.title ? esc(w.title) : undefined,
      }))
      .filter(
        (p): p is { filePath: string; caption: string | undefined } =>
          !!p.filePath,
      );
    if (!photos.length) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.worksEmpty(), {
        replyMarkup: keyboard,
      });
      return;
    }
    await this.api.sendMediaGroup(chatId, photos);
    const appUrl = kabinetUrl(companyId);
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.worksFooter(photos.length, total),
      {
        replyMarkup: appUrl
          ? this.api.inlineKeyboard([
              [
                {
                  text: CUSTOMER_COPY.worksAllBtn(),
                  web_app: { url: `${appUrl}/works` },
                },
              ],
            ])
          : keyboard,
      },
    );
  }

  private async sendServiceCatalog(chatId: string): Promise<void> {
    const companyId = this.companyId();
    const [company, services] = await Promise.all([
      this.companyRepo.findOne({
        where: { id: companyId },
        select: [
          'id',
          'name',
          'timingRules',
          'autoPromiseEnabled',
          'telegramBotDescription',
        ],
      }),
      this.serviceRepo.find({
        where: { companyId, isActive: true },
        select: [
          'id',
          'name',
          'pricePerUnit',
          'onSitePricePerUnit',
          'expressPricePerUnit',
          'unitType',
          'fulfillmentScope',
          'itemName',
          'itemKind',
          'variantName',
          'sizeName',
          'typeName',
          'translations',
        ],
      }),
    ]);
    const settings = await this.flow.settingsFor(companyId);
    const calc = kabinetButton(
      companyId,
      'prices',
      CUSTOMER_COPY.pricesCalcBtn(),
    );
    const rows: TelegramInlineButton[][] = [
      ...(calc && services.length ? [[calc]] : []),
      ...((await this.flow.hasWorks(companyId))
        ? [[{ text: cbtn('WORKS'), callback_data: WORKS_CALLBACK }]]
        : []),
    ];
    const catalog = formatServiceCatalog(
      company?.name?.trim() || L('Korxona', 'Компания'),
      services,
      {
        freeTrip: tripIsFree(settings.ai.faq, companyTexts(settings, company)),
        freeVisit: visitIsFree(
          settings.ai.faq,
          companyTexts(settings, company),
        ),
        leadDays: company
          ? customerLeadDays(company, OrderType.STANDARD)
          : null,
      },
    );
    const text =
      calc && services.length
        ? `${catalog}\n\n${esc(pricesHintText(calc.text))}`
        : catalog;
    await this.api.sendMessage(chatId, text, {
      // Portfolio bo'lsa — «Ishlarimiz» shu yerda (menyuda emas): narxni
      // ko'rgan odam natijani ham ko'rmoqchi bo'ladi.
      replyMarkup: rows.length
        ? this.api.inlineKeyboard(rows)
        : await this.keyboardFor(chatId),
    });
  }

  /** Salomdagi buyum nomlari — katalogdan, ro'yxat tartibida (gilam birinchi). */
  private async catalogItems(companyId: string): Promise<string[]> {
    const services = await this.serviceRepo.find({
      where: { companyId, isActive: true },
      select: ['id', 'name', 'itemName', 'itemKind', 'translations'],
    });
    const locale = getBotLocale();
    const rank = (s: Service) => SERVICE_ITEM_KINDS.indexOf(serviceItemKind(s));
    return [
      ...new Set(
        [...services]
          .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
          .map((s) => localizedService(s, locale).baseItemName),
      ),
    ];
  }

  private async sendAccount(chatId: string): Promise<void> {
    const customer = await this.findLinked(chatId);
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: await this.linkKeyboard(chatId),
      });
      return;
    }
    if (
      (Number(customer.debtBalance) || 0) <= 0.5 &&
      (await this.isFreshCustomer(customer))
    ) {
      const { ordering } = await this.flow.settingsFor(customer.companyId);
      await this.api.sendMessage(chatId, CUSTOMER_COPY.accountFresh(ordering), {
        replyMarkup: ordering
          ? this.api.inlineKeyboard(this.orderButtonRows())
          : await this.keyboardFor(chatId),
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
    // Qoldiq server bilan bir xil — kutilayotgan kechish ham ayiriladi.
    const openViews = await withPendingWaivers(this.orderRepo.manager, open);
    const payRows = await this.flow.payButtons(customer);
    await this.api.sendMessage(
      chatId,
      formatCustomerAccount({
        companyName: customer.company?.name?.trim() || L('Korxona', 'Компания'),
        fullName: customer.fullName,
        debtBalance: Number(customer.debtBalance) || 0,
        debtDueText: formatBusinessDate(customer.debtDueAt),
        openOrders: openViews.map((o) => ({
          orderNumber: o.orderNumber,
          statusTitle: customerOrderStatus(o).title,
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
          : await this.keyboardFor(chatId),
      },
    );
  }

  /** «Buyurtmalarim» va `/buyurtmalar 12`. */
  private async sendOrders(
    chatId: string,
    text: string,
    /** «Buyurtmam qayerda?» deb raqamini berdi — bo'sh ro'yxat javob emas. */
    looking = false,
  ): Promise<void> {
    const customer = await this.findLinked(chatId);
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink(), {
        replyMarkup: await this.linkKeyboard(chatId),
      });
      return;
    }

    // Menyu tugmasi (istalgan tilda) — argument yo'q; `/buyurtmalar 12`.
    const arg = matchCustomerButton(text)
      ? ''
      : text.replace(/^\/buyurtmalar?\s*/i, '').trim();
    const num = parseInt(arg.replace(/\D/g, ''), 10);
    if (Number.isFinite(num) && num > 0 && arg) {
      await this.sendOrderDetail(chatId, customer, num);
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
      if (!hasRequest && looking) {
        await this.api.sendMessage(chatId, CUSTOMER_COPY.ordersNotFound(), {
          replyMarkup: await this.keyboardFor(chatId),
        });
      } else if (!hasRequest) {
        const { ordering } = await this.flow.settingsFor(customer.companyId);
        await this.api.sendMessage(chatId, CUSTOMER_COPY.ordersEmpty(), {
          replyMarkup: ordering
            ? this.api.inlineKeyboard(this.orderButtonRows())
            : await this.keyboardFor(chatId),
        });
      }
      return;
    }

    if (orders.length === 1) {
      const [view] = await withPendingWaivers(this.orderRepo.manager, orders);
      await this.api.sendMessage(chatId, formatCustomerOrderDetail(view), {
        replyMarkup: this.complainable(view)
          ? this.complaintKeyboard(view.id)
          : await this.keyboardFor(chatId),
      });
      return;
    }

    const lines = orders.map((o) => formatOrderListLine(o));
    const rows = orders.map((o) => [
      {
        text: formatCustomerOrderButton(o),
        callback_data: `co:${o.orderNumber}`,
      },
    ]);
    // Shikoyat — baho qo'ygandan keyin ham (yaqinda yakunlangan buyurtma bo'lsa).
    if (orders.some((o) => this.complainable(o))) {
      rows.push([
        {
          text: CUSTOMER_COPY.complaintBtn(),
          callback_data: COMPLAINT_PICK_CALLBACK,
        },
      ]);
    }
    await this.api.sendMessage(chatId, CUSTOMER_COPY.ordersList(lines), {
      replyMarkup: this.api.inlineKeyboard(rows),
    });
  }

  private async sendOrderDetail(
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
    await this.api.sendMessage(
      chatId,
      order
        ? formatCustomerOrderDetail(
            await withPendingWaiver(this.orderRepo.manager, order),
          )
        : CUSTOMER_COPY.orderNotFound(orderNumber),
      {
        replyMarkup:
          order && this.complainable(order)
            ? this.complaintKeyboard(order.id)
            : await this.keyboardFor(chatId),
      },
    );
  }

  /** Yakunlangan, oxirgi 30 kun ichida — mijoz shikoyat qila oladi. */
  private complainable(o: Order): boolean {
    if (o.status !== OrderLifecycleStatus.COMPLETED) return false;
    const at = (o.deliveredAt ?? o.updatedAt)?.getTime?.() ?? 0;
    return Date.now() - at < 30 * 86_400_000;
  }

  private complaintKeyboard(orderId: string) {
    return this.api.inlineKeyboard([
      [
        {
          text: CUSTOMER_COPY.complaintBtn(),
          callback_data: `${COMPLAINT_CALLBACK_PREFIX}${orderId}`,
        },
      ],
    ]);
  }

  /** «Shikoyat qilish» ro'yxatdan — qaysi buyurtma? */
  private async sendComplaintPick(chatId: string): Promise<void> {
    const customer = await this.findLinked(chatId);
    if (!customer) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.needLink());
      return;
    }
    const orders = (
      await this.orderRepo.find({
        where: {
          companyId: customer.companyId,
          customerId: customer.id,
          status: OrderLifecycleStatus.COMPLETED,
        },
        relations: ['items', 'items.service', 'customer'],
        order: { orderNumber: 'DESC' },
        take: 8,
      })
    ).filter((o) => this.complainable(o));
    if (!orders.length) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.complaintNoOrders());
      return;
    }
    await this.api.sendMessage(chatId, CUSTOMER_COPY.complaintPickOrder(), {
      replyMarkup: this.api.inlineKeyboard(
        orders.map((o) => [
          {
            text: formatCustomerOrderButton(o),
            callback_data: `${COMPLAINT_CALLBACK_PREFIX}${o.id}`,
          },
        ]),
      ),
    });
  }

  // ─── Yordamchilar ───────────────────────────────────────────────────

  private findLinked(chatId: string): Promise<Customer | null> {
    return this.customerRepo.findOne({
      where: { telegramChatId: chatId, companyId: this.companyId() },
      relations: ['company'],
    });
  }

  /** «Raqamingizni ulashing» — Kabinet rejimida pastki menyu yo'q, tugma shu yerda. */
  private async linkKeyboard(chatId: string): Promise<Record<string, unknown>> {
    return kabinetOn() ? contactOnlyKeyboard() : this.keyboardFor(chatId);
  }

  /**
   * Bog'langan mijozga to'liq menyu, mehmonga ochiq qism. «Buyurtma
   * berish» tugmasi korxona sozlamasiga bog'liq.
   */
  private async keyboardFor(chatId: string): Promise<Record<string, unknown>> {
    const ordering = await this.flow.orderingFor(this.companyId(), chatId);
    const works = await this.flow.hasWorks(this.companyId());
    const ai = await this.flow.aiChatOn(this.companyId());
    return (await this.findLinked(chatId))
      ? customerKeyboard({ ordering, works, ai })
      : prospectKeyboard({ ordering, works, ai });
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

  /** Nom / mijozlar aloqa telefoni / manzil / ish vaqti. */
  private async resolveContact(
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
        'contactLinks',
      ],
    });
    if (!company) return null;
    const settings = await this.flow.settingsFor(companyId);
    return companyContactOf(company, settings.hours);
  }
}
