import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  CustomerAppCode,
  type CustomerAppCodeChannel,
  type CustomerAppCodePurpose,
} from '../../entities/customer-app-code.entity';
import { CustomerAppSession } from '../../entities/customer-app-session.entity';
import { CustomerFamilyLink } from '../../entities/customer-family-link.entity';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import { TelegramApiService } from '../telegram-bot/telegram-api.service';
import { companyHasCustomerBot } from '../companies/company-telegram.util';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { EskizSendRejectedError, EskizSmsService } from '../sms/eskiz-sms.service';
import { SmsCodeTemplatesService } from '../sms/sms-code-templates.service';
import {
  smsLoginCode,
  smsPhoneTail,
  smsContactPhone,
  smsPhoneChanged,
  smsSegments,
  type CustomerSmsKind,
} from '../sms/customer-sms';
import { CustomerFamilyService, familyOff } from '../customer-family/customer-family.service';
import { CUSTOMER_COPY } from '../telegram-bot/telegram-customer-copy';
import { KABINET_WEB_SIGNUP_NOTE } from '../telegram-bot/customer-bot-request.service';
import {
  KabinetWebLoginService,
  TG_LOGIN_START_PREFIX,
  TG_LOGIN_TTL_MS,
} from '../telegram-bot/kabinet-web-login.service';
import { familyAddBlock, FAMILY_SWITCH } from '../customer-family/family-rules';
import { CustomerAppService, type CustomerAppContext } from './customer-app.service';
import {
  CODE_COMPANY_DAILY_SMS_MAX,
  FAMILY_REQUESTER_DAILY_MAX,
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  CODE_COOLDOWN_MS,
  SESSION_TTL_DAYS,
  codeRequestBlock,
  dailyUnlockSeconds,
  deviceNameFromUa,
  generateCode,
  hashCode,
  isCodeShape,
  maskPhone,
} from './web-login-rules';

/** Ekran xatoni KOD bo'yicha o'z tilida aytadi; matn — zaxira. */
const bad = (message: string, code: string) => new BadRequestException({ message, code });

const SAME_DIGITS = `RIGHT(regexp_replace(COALESCE("c"."phone_number", ''), '\\D', '', 'g'), 9)`;

/** Kod so'ralgandan keyingi javob — kim mijoz ekanidan qat'i nazar BIR XIL. */
export type CodeSentView = {
  ok: true;
  phone: string;
  expiresInSeconds: number;
  resendInSeconds: number;
};

/**
 * Kabinetga brauzerdan kirish (telefon + SMS kod) va oila a'zosini kod
 * bilan qo'shish.
 *
 * Qoidalar (`docs/agents/eskiz-sms-rules.md`, foydalanuvchi bilan
 * kelishilgan 2026-11-24):
 * - brauzerdagi Kabinet korxona «Mijozlarga SMS» ni yoqqanda ishlaydi —
 *   bitta o'chirgich, bitta pul qarori;
 * - kod HAR raqamga boradi (2026-11-26 dan — brauzerda ham ro'yxatdan
 *   o'tish): kodni so'ragan odam o'z raqamini tasdiqlaydi, kod to'g'ri
 *   bo'lsa karta yo'q bo'lsa ochiladi (`registerWebCustomer`). Javob hamma
 *   raqamga bir xil — kim mijoz ekani bilinmaydi;
 * - karta Telegramga ulangan bo'lsa kod korxona botiga (bepul);
 * - «SMS yubormaslik» belgili mijozga SMS yo'q (`CustomerSmsService.claim`);
 * - sarf `sms_messages` ga, korxona hisobiga.
 */
/** Sutkalik chegara — qachon ochilishi bilan (mijoz ekrani aniq vaqtni ko'rsatadi). */
function dailyLimit(waitSeconds: number, code: 'CODE_DAILY' | 'FAMILY_DAILY') {
  return new HttpException(
    { message: 'Kod so‘rash chegarasi tugadi — keyinroq urinib ko‘ring', code, waitSeconds },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

@Injectable()
export class CustomerAppLoginService {
  private readonly logger = new Logger(CustomerAppLoginService.name);

  constructor(
    private readonly app: CustomerAppService,
    private readonly smsGate: CustomerSmsService,
    private readonly eskiz: EskizSmsService,
    private readonly codeTemplates: SmsCodeTemplatesService,
    private readonly telegram: TelegramApiService,
    private readonly family: CustomerFamilyService,
    private readonly webLogins: KabinetWebLoginService,
    @InjectRepository(CustomerAppCode)
    private readonly codes: Repository<CustomerAppCode>,
    @InjectRepository(CustomerAppSession)
    private readonly sessions: Repository<CustomerAppSession>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
  ) {}

  // ─── Kirish ──────────────────────────────────────────────────────────

  async requestLoginCode(
    companyId: string,
    rawPhone: string,
    /**
     * Telegram ichida boshqa raqam bilan kirish: kod FAQAT SMS — bot uni
     * kartaga ulangan (boshqa) Telegram'ga yuborardi, bu yerdagi odam esa
     * raqam egasi ekanini isbotlamasdi.
     */
    opts: { smsOnly?: boolean } = {},
  ): Promise<CodeSentView> {
    const company = await this.webCompany(companyId);
    const phone = this.requirePhone(rawPhone);
    await this.assertCanRequest(companyId, phone);
    await this.assertCompanyDailyCap(companyId);

    const customer = await this.byPrimaryPhone(companyId, phone);
    const code = generateCode();
    const row = await this.saveCode({
      companyId,
      purpose: 'login',
      phone,
      customerId: customer?.id ?? null,
      requesterId: null,
      code,
    });
    // Eskiz'da korxona nomi o'zgaruvchan qism bo'lib tasdiqlangan shablon
    // (my.eskiz.uz, izoh bilan, 2026-12-02). 2026-12-01 dan bu yerda
    // vaqtincha parol tiklash matni ketardi — shablon tasdiqlangach qaytarildi.
    const text = (name: string | null) => smsLoginCode({ company: name, code });
    // FONDA: javob mijozligidan qat'i nazar bir xil vaqtda qaytsin — kod
    // yuborish (Eskiz, bot) kutilsa, mavjud raqam sekinroq javob berib,
    // kim mijoz ekanini vaqtdan bilish mumkin bo'lardi. Yangi raqamga ham
    // kod ketadi — u shu kod bilan ro'yxatdan o'tadi.
    this.track(
      (customer && !opts.smsOnly
        ? this.deliver(company, customer, 'login_code', code, text, () =>
            CUSTOMER_COPY.kabinetLoginCode(code),
          )
        : this.deliverSms(company, phone, 'login_code', code, text, false)
      ).then((channel) => this.codes.update({ id: row.id }, { channel })),
    );
    return this.sentView(phone);
  }

  private readonly pending = new Set<Promise<unknown>>();

  private track(p: Promise<unknown>) {
    const run = p.catch((err) =>
      this.logger.warn(`Kabinet kodi yetkazilmadi: ${String(err)}`),
    );
    this.pending.add(run);
    void run.finally(() => this.pending.delete(run));
  }

  /** Fonda ketayotgan yuborishlar tugashini kutish (testlar uchun). */
  async settled(): Promise<void> {
    await Promise.all([...this.pending]);
  }

  async verifyLogin(
    companyId: string,
    rawPhone: string,
    code: string,
    userAgent: string | null,
  ) {
    const company = await this.webCompany(companyId);
    const phone = this.requirePhone(rawPhone);
    const { customer, isNew } = await this.consumeLogin(companyId, phone, code);
    const token = await this.openSession(companyId, customer.id, phone, userAgent);
    return { token, companyName: company.name, isNew };
  }

  /**
   * Telegram ichida boshqa raqam bilan kirish: SMS kod to'g'ri bo'lsa shu
   * Telegram o'sha raqamdagi kartaga ULANADI (karta boshqa Telegram'ga
   * ulangan bo'lsa — bu yangisiga o'tadi: kod raqam egasi ekanini
   * isbotlaydi). Keyin Kabinet oddiy Telegram sessiyasini oladi.
   */
  async linkTelegramByCode(companyId: string, chatId: string, rawPhone: string, code: string) {
    await this.webCompany(companyId);
    const phone = this.requirePhone(rawPhone);
    const { customer, isNew } = await this.consumeLogin(companyId, phone, code);
    await this.customers.manager.transaction(async (manager) => {
      const repo = manager.getRepository(Customer);
      // Shu korxonada bir chat — bitta karta (unikal indeks).
      await repo.update({ companyId, telegramChatId: chatId }, { telegramChatId: null });
      await repo.update({ id: customer.id, companyId }, { telegramChatId: chatId });
    });
    return { ok: true as const, isNew };
  }

  /** Kirish kodi → karta (raqam bazada bo'lmasa — ismsiz yangi karta). */
  private async consumeLogin(companyId: string, phone: string, code: string) {
    const row = await this.consume(companyId, phone, 'login', code, undefined, true);
    let customer = row.customerId
      ? await this.customers.findOne({ where: { id: row.customerId, companyId } })
      : null;
    let isNew = false;
    if (!row.customerId) {
      // Kod yuborilgan paytda raqam bazada yo'q edi — ro'yxatdan o'tish.
      // Orada karta paydo bo'lgan bo'lsa (operator ochdi) — o'shanga kiradi.
      const made = await this.registerWebCustomer(companyId, phone);
      customer = made.customer;
      isNew = made.isNew;
    }
    // Kod yuborilgandan keyin raqam boshqa kartaga o'tgan bo'lsa — yaroqsiz.
    if (!customer || normalizeUzPhone(customer.phoneNumber ?? '') !== phone) {
      throw bad('Kod noto‘g‘ri', 'CODE_WRONG');
    }
    return { customer, isNew };
  }

  /**
   * Brauzer sessiyasi — SMS kod va Telegram orqali kirish BITTA yo'ldan.
   * Sessiya raqamga bog'lanadi: kartaning asosiy raqami o'zgarsa token o'ladi.
   */
  async openSession(
    companyId: string,
    customerId: string,
    phone: string,
    userAgent: string | null,
  ): Promise<string> {
    const now = new Date();
    const session = await this.sessions.save(
      this.sessions.create({
        companyId,
        customerId,
        phone,
        deviceName: deviceNameFromUa(userAgent),
        lastSeenAt: now,
        expiresAt: new Date(now.getTime() + SESSION_TTL_DAYS * 86_400_000),
        revokedAt: null,
      }),
    );
    return this.app.signWeb(companyId, session.id, customerId, customerId);
  }

  /**
   * Brauzerda ro'yxatdan o'tgan odam — ismsiz karta (ism Kabinetda
   * so'raladi). Raqam qulfi bot va murojaatlar bilan BIR
   * (`bot-request:<korxona>:<raqam>`) — bir vaqtda ikki karta ochilmaydi.
   * «Soxta» uni o'chira oladi (`isUnusedKabinetSignup`).
   */
  private async registerWebCustomer(
    companyId: string,
    phone: string,
  ): Promise<{ customer: Customer; isNew: boolean }> {
    return this.customers.manager.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `bot-request:${companyId}:${phone.replace(/\D/g, '').slice(-9)}`,
      ]);
      const existing = await manager
        .getRepository(Customer)
        .createQueryBuilder('c')
        .where('c.companyId = :companyId', { companyId })
        .andWhere(`${SAME_DIGITS} = :local`, { local: phone.slice(-9) })
        .orderBy('c.createdAt', 'ASC')
        .getOne();
      if (existing) return { customer: existing, isNew: false };
      const customer = await manager.save(
        manager.create(Customer, {
          companyId,
          fullName: phone,
          nameUnknown: true,
          phoneNumber: phone,
          sourceNote: KABINET_WEB_SIGNUP_NOTE,
        }),
      );
      return { customer, isNew: true };
    });
  }

  // ─── Telegram orqali kirish ──────────────────────────────────────────

  /**
   * Chipta va korxona botiga havola. Bot odamni taniydi (yoki raqamini
   * olib karta ochadi) — brauzer `telegramPoll` bilan sessiya oladi.
   * SMS ga bog'liq EMAS: faqat korxona boti kerak (bepul).
   */
  async telegramStart(companyId: string) {
    const company = await this.companies.findOne({
      where: { id: companyId, isActive: true },
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    const bot = company.telegramBotUsername?.trim().replace(/^@/, '');
    if (!companyHasCustomerBot(company) || !bot) {
      throw new ForbiddenException({
        message: 'Bu korxonada Telegram boti ulanmagan',
        code: 'TG_LOGIN_OFF',
      });
    }
    const { nonce } = await this.webLogins.start(companyId);
    return {
      nonce,
      url: `https://t.me/${bot}?start=${TG_LOGIN_START_PREFIX}${nonce}`,
      expiresInSeconds: Math.floor(TG_LOGIN_TTL_MS / 1000),
    };
  }

  async telegramPoll(companyId: string, nonce: string, userAgent: string | null) {
    const res = await this.webLogins.take(companyId, nonce);
    if (res.status !== 'ready') return { status: res.status };
    const customer = await this.customers.findOne({
      where: { id: res.customerId, companyId },
      select: ['id', 'phoneNumber', 'nameUnknown'],
    });
    const phone = normalizeUzPhone(customer?.phoneNumber ?? '');
    if (!customer || !phone) return { status: 'expired' as const };
    const token = await this.openSession(companyId, customer.id, phone, userAgent);
    const company = await this.companies.findOneOrFail({ where: { id: companyId } });
    return {
      status: 'ready' as const,
      token,
      companyName: company.name,
      isNew: customer.nameUnknown === true,
    };
  }

  async logout(ctx: CustomerAppContext) {
    if (ctx.sessionId) {
      await this.sessions.update(
        { id: ctx.sessionId, companyId: ctx.companyId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    }
    return { ok: true as const };
  }

  // ─── Oila a'zosi ─────────────────────────────────────────────────────

  /**
   * Kirgan mijoz yaqinining (karta EGASI) raqamini yozadi → kod EGASIGA
   * boradi. Egasi kodni aytsagina bog'lanish ochiladi — ma'lumot uniki,
   * rozilikni u beradi.
   */
  async requestFamilyCode(ctx: CustomerAppContext, rawPhone: string): Promise<CodeSentView> {
    // O'chiq bo'lsa — SMS (pulli) ketmasin: bayroq eng birinchi.
    if (!FAMILY_SWITCH.enabled) throw familyOff();
    this.app.assertOwnCard(ctx);
    const company = await this.companies.findOneOrFail({ where: { id: ctx.companyId } });
    const phone = this.requirePhone(rawPhone);
    // Kirgan mijoz boshqa raqamlarga pullik SMS «tarqatmasin» va raqamlarni
    // birma-bir sinab kim mijoz ekanini bilmasin: HAR urinish (topilmagani
    // ham) so'rovchining sutkalik chegarasiga kiradi.
    await this.assertRequesterDaily(ctx.companyId, 'family', ctx.selfId, 'FAMILY_DAILY');
    const pair = await this.familyPair(ctx, phone).catch(async (err: unknown) => {
      await this.saveCode({
        companyId: ctx.companyId,
        purpose: 'family',
        phone,
        customerId: null,
        requesterId: ctx.selfId,
        code: generateCode(),
      });
      throw err;
    });
    const { owner, self } = pair;
    await this.assertCanRequest(ctx.companyId, phone);
    await this.assertCompanyDailyCap(ctx.companyId);

    const code = generateCode();
    const row = await this.saveCode({
      companyId: ctx.companyId,
      purpose: 'family',
      phone,
      customerId: owner.id,
      requesterId: self.id,
      code,
    });
    // Faqat bot — SMS EMAS (rahbar, 2026-12-04): oila kodi SMS'i olib
    // tashlandi. Egasi botga ulanmagan bo'lsa kod ketmaydi — u korxona
    // orqali bog'lanadi. Botda ism EMAS, raqamning oxiri (ismni mijozning
    // o'zi yozadi — reklama, havola bo'lishi mumkin).
    let channel: CustomerAppCodeChannel = 'none';
    if (owner.telegramChatId && companyHasCustomerBot(company)) {
      const sent = await this.telegram
        .sendMessage(
          owner.telegramChatId,
          CUSTOMER_COPY.kabinetFamilyCode(smsPhoneTail(self.phoneNumber), code),
          { token: company.telegramBotToken },
        )
        .catch(() => false);
      if (sent) channel = 'telegram';
    }
    await this.codes.update({ id: row.id }, { channel });
    if (channel === 'none') {
      throw bad('Bu raqamga kod yuborib bo‘lmadi — korxonaga qo‘ng‘iroq qiling', 'CODE_NOT_SENT');
    }
    return this.sentView(phone);
  }

  async verifyFamily(ctx: CustomerAppContext, rawPhone: string, code: string) {
    this.app.assertOwnCard(ctx);
    const phone = this.requirePhone(rawPhone);
    const { owner, self } = await this.familyPair(ctx, phone);
    const row = await this.consume(ctx.companyId, phone, 'family', code, self.id);
    if (row.customerId !== owner.id) throw bad('Kod noto‘g‘ri', 'CODE_WRONG');
    await this.family.addByCustomer(ctx.companyId, owner.id, self);
    return { ok: true as const, customerId: owner.id, name: owner.fullName };
  }

  // ─── Asosiy raqamni almashtirish ─────────────────────────────────────

  /**
   * Kirgan mijoz yangi raqamini yozadi → kod shu YANGI raqamga SMS bilan
   * (raqam haqiqatan uniki ekanining isboti). Kirish kodidagi chegaralar
   * shu yerda ham: raqamga kutish va sutkalik son, korxona sutkalik SMS'i,
   * so'rovchiga sutkada 5 ta.
   */
  async requestPhoneChange(ctx: CustomerAppContext, rawPhone: string): Promise<CodeSentView> {
    this.app.assertOwnCard(ctx);
    const company = await this.webCompany(ctx.companyId);
    const phone = this.requirePhone(rawPhone);
    const self = await this.customers.findOne({
      where: { id: ctx.selfId, companyId: ctx.companyId },
    });
    if (!self) throw new NotFoundException('Topilmadi');
    if (normalizeUzPhone(self.phoneNumber ?? '') === phone) {
      throw bad('Bu hozirgi raqamingiz', 'PHONE_SAME');
    }
    await this.assertRequesterDaily(ctx.companyId, 'phone', self.id, 'CODE_DAILY');
    // Raqam boshqa kartada — birlashtirish rahbar qarori; kod yuborilmaydi.
    const other = await this.byPrimaryPhone(ctx.companyId, phone);
    if (other && other.id !== self.id) {
      throw bad('Bu raqam boshqa hisobda — korxona bilan bog‘laning', 'PHONE_TAKEN');
    }
    await this.assertCanRequest(ctx.companyId, phone);
    await this.assertCompanyDailyCap(ctx.companyId);

    const code = generateCode();
    const row = await this.saveCode({
      companyId: ctx.companyId,
      purpose: 'phone',
      phone,
      customerId: self.id,
      requesterId: self.id,
      code,
    });
    // Faqat SMS: bot kodni ESKI raqam egasining chatiga yuborardi — isbot emas.
    const channel = await this.deliverSms(
      company,
      phone,
      'login_code',
      code,
      (name) => smsLoginCode({ company: name, code }),
      false,
    );
    await this.codes.update({ id: row.id }, { channel });
    if (channel === 'none') {
      throw bad('Bu raqamga kod yuborib bo‘lmadi — korxonaga qo‘ng‘iroq qiling', 'CODE_NOT_SENT');
    }
    return this.sentView(phone);
  }

  /**
   * Kod to'g'ri — asosiy raqam almashadi, eski raqam qo'shimcha bo'lib
   * qoladi (bo'sh bo'lsa). Joriy brauzer sessiyasi yangi raqamga o'tadi,
   * boshqa qurilmalar chiqariladi; ESKI raqamga ogohlantirish.
   */
  async verifyPhoneChange(ctx: CustomerAppContext, rawPhone: string, code: string) {
    this.app.assertOwnCard(ctx);
    const phone = this.requirePhone(rawPhone);
    const before = await this.customers.findOne({
      where: { id: ctx.selfId, companyId: ctx.companyId },
    });
    if (!before) throw new NotFoundException('Topilmadi');
    const row = await this.consume(ctx.companyId, phone, 'phone', code, before.id);
    if (row.customerId !== before.id) throw bad('Kod noto‘g‘ri', 'CODE_WRONG');
    const res = await this.app.applyVerifiedPhone(ctx.companyId, before.id, phone);
    if (res === 'taken') {
      throw bad('Bu raqam boshqa hisobda — korxona bilan bog‘laning', 'PHONE_TAKEN');
    }
    if (res === 'same') throw bad('Bu hozirgi raqamingiz', 'PHONE_SAME');
    if (res !== 'ok') throw new NotFoundException('Topilmadi');

    // Sessiyalar raqamga bog'langan (`assertOpen`): joriysi yangi raqamga
    // o'tadi, qolganlari yopiladi — eski raqam bilan ochilgan begona qurilma
    // ham chiqadi.
    if (ctx.sessionId) {
      await this.sessions.update(
        { id: ctx.sessionId, companyId: ctx.companyId, revokedAt: IsNull() },
        { phone },
      );
    }
    await this.sessions
      .createQueryBuilder()
      .update(CustomerAppSession)
      .set({ revokedAt: () => 'now()' })
      .where('company_id = :cid AND customer_id = :id AND revoked_at IS NULL', {
        cid: ctx.companyId,
        id: before.id,
      })
      .andWhere(ctx.sessionId ? 'id <> :sid' : '1=1', { sid: ctx.sessionId })
      .execute();

    this.track(this.notifyOldPhone(ctx.companyId, before, phone));
    return { ok: true as const, phone };
  }

  /** Eski raqam egasiga: Telegram bo'lsa bot (bepul), aks holda SMS. */
  private async notifyOldPhone(companyId: string, before: Customer, newPhone: string) {
    const company = await this.companies.findOne({ where: { id: companyId } });
    if (!company) return;
    const tail = smsPhoneTail(newPhone);
    const contactPhone = smsContactPhone(company);
    if (before.telegramChatId && companyHasCustomerBot(company)) {
      const sent = await this.telegram
        .sendMessage(before.telegramChatId, CUSTOMER_COPY.kabinetPhoneChanged(tail, contactPhone), {
          token: company.telegramBotToken,
        })
        .catch(() => false);
      if (sent) return;
    }
    const oldPhone = normalizeUzPhone(before.phoneNumber ?? '');
    if (!oldPhone) return;
    // SMS'da korxona raqami SHART (qayerga qo'ng'iroq qilish). Raqamsiz
    // matn Eskiz'da tasdiqlanmagan — yuborilsa ham rad etilardi.
    if (!contactPhone) {
      this.logger.warn(`Raqam almashgani SMS'i ketmadi: korxonada aloqa raqami yo'q (${companyId})`);
      return;
    }
    await this.deliverSms(
      company,
      oldPhone,
      'phone_changed',
      '',
      (name) => smsPhoneChanged({ company: name, newPhone, contactPhone }),
      false,
    );
  }

  // ─── Ichki ───────────────────────────────────────────────────────────

  /** Brauzerdagi Kabinet faqat «Mijozlarga SMS» yoqilgan korxonada. */
  private async webCompany(companyId: string): Promise<Company> {
    const company = await this.companies.findOne({
      where: { id: companyId, isActive: true },
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    if (!(await this.smsGate.webLoginAvailable(companyId))) {
      throw new ForbiddenException({
        message: 'Hozircha telefon raqami bilan kirib bo‘lmaydi',
        code: 'WEB_LOGIN_OFF',
      });
    }
    return company;
  }

  private requirePhone(raw: string): string {
    const phone = normalizeUzPhone(raw ?? '');
    if (!phone) throw bad('Telefon raqamini to‘g‘ri kiriting', 'PHONE_INVALID');
    return phone;
  }

  private async assertCanRequest(companyId: string, phone: string) {
    const recent = await this.codes.find({
      where: { companyId, phone, createdAt: MoreThan(new Date(Date.now() - 86_400_000)) },
      select: ['id', 'createdAt'],
    });
    const block = codeRequestBlock(recent.map((r) => r.createdAt), new Date());
    if (!block) return;
    if (block.reason === 'cooldown') {
      throw new HttpException(
        {
          message: `Qayta yuborish uchun ${block.waitSeconds} soniya kuting`,
          code: 'CODE_COOLDOWN',
          waitSeconds: block.waitSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    throw dailyLimit(block.waitSeconds, 'CODE_DAILY');
  }

  /**
   * So'rovchining sutkalik chegarasi (oila kodi, raqam almashtirish) — qachon
   * ochilishi javobda (`waitSeconds`), ekranda aniq vaqt.
   */
  private async assertRequesterDaily(
    companyId: string,
    purpose: 'family' | 'phone',
    requesterId: string,
    code: 'FAMILY_DAILY' | 'CODE_DAILY',
  ) {
    const rows = await this.codes.find({
      where: {
        companyId,
        purpose,
        requesterId,
        createdAt: MoreThan(new Date(Date.now() - 86_400_000)),
      },
      select: ['id', 'createdAt'],
    });
    const wait = dailyUnlockSeconds(
      rows.map((r) => r.createdAt),
      FAMILY_REQUESTER_DAILY_MAX,
      new Date(),
    );
    if (wait > 0) throw dailyLimit(wait, code);
  }

  /**
   * Korxonaga sutkalik kirish SMS'i chegarasi — raqam tekshirilishidan
   * OLDIN, ya'ni javob mijozligidan qat'i nazar bir xil.
   */
  private async assertCompanyDailyCap(companyId: string) {
    // Har kod sanaladi (fonda ketayotgani — kanal hali `none` — ham);
    // faqat bepul Telegram yetkazilgani chiqariladi.
    const sent = await this.codes
      .createQueryBuilder('k')
      .where('k.companyId = :companyId', { companyId })
      // Yangi raqamga ham kod ketadi (ro'yxatdan o'tish) — hammasi sanaladi.
      .andWhere("k.channel <> 'telegram'")
      .andWhere('k.createdAt > :since', { since: new Date(Date.now() - 86_400_000) })
      .getCount();
    if (sent >= CODE_COMPANY_DAILY_SMS_MAX) {
      throw new HttpException(
        { message: 'Hozir kod yuborib bo‘lmadi — keyinroq urinib ko‘ring', code: 'CODE_BUSY' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private byPrimaryPhone(companyId: string, phone: string) {
    return this.customers
      .createQueryBuilder('c')
      .where('c.companyId = :companyId', { companyId })
      .andWhere(`${SAME_DIGITS} = :local`, { local: phone.slice(-9) })
      .orderBy('c.createdAt', 'ASC')
      .getOne();
  }

  private async saveCode(input: {
    companyId: string;
    purpose: CustomerAppCodePurpose;
    phone: string;
    customerId: string | null;
    requesterId: string | null;
    code: string;
  }) {
    const row = this.codes.create({
      companyId: input.companyId,
      purpose: input.purpose,
      phone: input.phone,
      customerId: input.customerId,
      requesterId: input.requesterId,
      channel: 'none',
      codeHash: 'pending',
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
      attempts: 0,
      consumedAt: null,
    });
    const saved = await this.codes.save(row);
    await this.codes.update({ id: saved.id }, { codeHash: hashCode(saved.id, input.code) });
    if (process.env.NODE_ENV !== 'production') {
      // Ishlab chiqishda Eskiz test hisobi haqiqiy matnni yubormaydi — kod
      // logda. Javobda HECH QACHON qaytmaydi.
      this.logger.log(`[dev] Kabinet kodi ${input.purpose} ***${input.phone.slice(-4)}: ${input.code}`);
    }
    return saved;
  }

  /**
   * Kodni yetkazadi: Telegramga ulangan kartaga — korxona boti (bepul);
   * SMS — Telegramsiz kartaga, korxona «hammaga» ni tanlagan bo'lsa botdagiga
   * ham (`claim` — korxona o'chirgichi, voz kechish, oylik
   * chegara). Yetkazib bo'lmasa `none` — javob baribir bir xil.
   */
  private async deliver(
    company: Company,
    customer: Customer,
    kind: CustomerSmsKind,
    code: string,
    smsText: (name: string | null) => string,
    /** Botdagi matn — SMS nusxasi emas (to'liq nom, «@domen» qatorisiz). */
    botText: () => string,
  ): Promise<CustomerAppCodeChannel> {
    let viaTelegram = false;
    if (customer.telegramChatId && companyHasCustomerBot(company)) {
      viaTelegram = await this.telegram
        .sendMessage(customer.telegramChatId, botText(), {
          token: company.telegramBotToken,
        })
        .catch(() => false);
    }
    // Botga yetib borgan kod SMS bilan ham ketadimi — korxona sozlamasi
    // («Telegramdagi mijozga ham»), qaror `claim` da.
    return this.deliverSms(
      company,
      customer.phoneNumber ?? '',
      kind,
      code,
      smsText,
      viaTelegram,
    );
  }

  /** SMS bilan yetkazish (`claim` — korxona qoidasi, voz kechish, chegara). */
  private async deliverSms(
    company: Company,
    phone: string,
    kind: CustomerSmsKind,
    code: string,
    smsText: (name: string | null) => string,
    viaTelegram: boolean,
  ): Promise<CustomerAppCodeChannel> {
    // Kod SMS'i korxona nomi bilan faqat Eskiz uni shu korxona uchun
    // tasdiqlagan bo'lsa; aks holda «Cleanet» bilan (`SmsCodeTemplatesService`).
    const text = smsText(await this.codeTemplates.senderName(company, kind));
    const claim = await this.smsGate.claim({
      companyId: company.id,
      kind,
      phone,
      orderId: null,
      dedupeKey: null,
      segments: smsSegments(text),
      hasTelegram: viaTelegram,
    });
    const fallback = viaTelegram ? 'telegram' : 'none';
    if (!claim) return fallback;
    try {
      const res = await this.eskiz.deliver(phone, text);
      if (!res) {
        await this.smsGate.finish(claim, 'not_configured', null, null);
        return fallback;
      }
      await this.smsGate.finish(claim, 'sent', res.id, null);
      return 'sms';
    } catch (err) {
      await this.smsGate.finish(claim, 'failed', null, String(err), {
        rejected: err instanceof EskizSendRejectedError,
      });
      this.logger.warn(`Kabinet kodi yuborilmadi (${code.length} xona): ${String(err)}`);
      return fallback;
    }
  }

  /**
   * Oxirgi ochiq kod bilan solishtiradi. Urinish ATOMAR sanaladi (shart
   * bazada) — parallel so'rovlar chegarani aylanib o'tmasin. Xato javob
   * qatorning bor-yo'qligidan qat'i nazar bir xil.
   */
  private async consume(
    companyId: string,
    phone: string,
    purpose: CustomerAppCodePurpose,
    code: string,
    requesterId?: string,
    /** Kirishda karta bo'lmasligi mumkin — ro'yxatdan o'tish. */
    allowNoCustomer = false,
  ): Promise<CustomerAppCode> {
    if (!isCodeShape(code)) throw bad('Kod 4 raqamdan iborat bo‘lsin', 'CODE_WRONG');
    const row = await this.codes.findOne({
      where: {
        companyId,
        phone,
        purpose,
        consumedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
        ...(requesterId ? { requesterId } : {}),
      },
      order: { createdAt: 'DESC' },
    });
    if (!row) throw bad('Kod eskirgan — yangisini so‘rang', 'CODE_EXPIRED');
    const bumped = await this.codes
      .createQueryBuilder()
      .update(CustomerAppCode)
      .set({ attempts: () => 'attempts + 1' })
      .where('id = :id AND consumed_at IS NULL AND attempts < :max', {
        id: row.id,
        max: CODE_MAX_ATTEMPTS,
      })
      .execute();
    if (!bumped.affected) {
      throw bad('Urinishlar tugadi — yangi kod so‘rang', 'CODE_ATTEMPTS');
    }
    if (hashCode(row.id, code) !== row.codeHash || (!row.customerId && !allowNoCustomer)) {
      throw bad('Kod noto‘g‘ri', 'CODE_WRONG');
    }
    const taken = await this.codes
      .createQueryBuilder()
      .update(CustomerAppCode)
      .set({ consumedAt: () => 'now()' })
      .where('id = :id AND consumed_at IS NULL', { id: row.id })
      .execute();
    if (!taken.affected) throw bad('Kod eskirgan — yangisini so‘rang', 'CODE_EXPIRED');
    return row;
  }

  private async familyPair(ctx: CustomerAppContext, ownerPhone: string) {
    const self = await this.customers.findOne({
      where: { id: ctx.selfId, companyId: ctx.companyId },
    });
    if (!self) throw new NotFoundException('Topilmadi');
    const owner = await this.byPrimaryPhone(ctx.companyId, ownerPhone);
    if (!owner) {
      throw new NotFoundException({
        message: 'Bu raqam bizda yo‘q — yaqiningiz avval buyurtma bergan bo‘lishi kerak',
        code: 'FAMILY_NOT_FOUND',
      });
    }
    const active = await this.customers.manager.find(CustomerFamilyLink, {
      where: { companyId: ctx.companyId, customerId: owner.id, removedAt: IsNull() },
      select: ['id', 'memberPhone'],
    });
    const block = familyAddBlock({
      memberPhone: self.phoneNumber,
      ownerPhone: owner.phoneNumber,
      active: active.map((a) => a.memberPhone),
    });
    if (block === 'own_phone') throw bad('Bu o‘zingizning raqamingiz', 'FAMILY_OWN');
    if (block === 'duplicate') throw bad('Siz bu odamning buyurtmalarini allaqachon kuzatyapsiz', 'FAMILY_DUPLICATE');
    if (block === 'limit') throw bad('Bu odamni kuzatadiganlar soni to‘lgan', 'FAMILY_LIMIT');
    if (block) throw bad('Raqamingiz topilmadi', 'PHONE_INVALID');
    return { owner, self };
  }

  private sentView(phone: string): CodeSentView {
    return {
      ok: true,
      phone: maskPhone(phone),
      expiresInSeconds: Math.floor(CODE_TTL_MS / 1000),
      resendInSeconds: Math.floor(CODE_COOLDOWN_MS / 1000),
    };
  }
}
