import { TALK_MODEL } from '../talk/talk-rules';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationCategory, UserRole } from '../../../common/enums';
import {
  AI_PLATFORM_KEY_FAILED_EVENT,
  type AiPlatformKeyFailedEvent,
} from '../../../common/events/ai-key.event';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { AiUsageDay } from '../../../entities/ai-usage-day.entity';
import { NotificationReminder } from '../../../entities/notification-reminder.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import { PlatformSettingsService } from '../../platform-settings/platform-settings.service';
import {
  AiDisabledException,
  CompanyAiSettingsService,
  type CompanyAiControl,
} from '../company-ai/company-ai-settings.service';
import {
  limitsForKeySource,
  ownKeyFailure,
  personCeilingFor,
} from '../company-ai/company-ai-rules';
import {
  AI_LIMIT_MESSAGES,
  AI_CUSTOMER_BOT_USER_ID,
  AI_SYSTEM_USER_ID,
  aiBudgetCrossed,
  aiBudgetShare,
  aiLimitBlock,
  personDailyLimit,
  personDailyScope,
  platformKeyFailureText,
  type AiLimitBlock,
  type AiLimits,
} from './ai-usage-rules';
import type { AiTask } from './ai-tasks';
import { estimateCostUsd, priceFor } from './llm-pricing';
import { llmFailureReason, type LlmFailureReason } from './llm-errors';
import type { LlmConfig, LlmUsage } from './llm.types';

/** Telegram/push matni (ilovada `notif.ai_own_key_failed_*` to'rt tilda). */
const OWN_KEY_FAILURE_TEXT: Record<
  Exclude<LlmFailureReason, 'other'>,
  { title: string; body: string }
> = {
  auth: {
    title: 'O‘z AI kalitingiz ishlamayapti',
    body: 'Provayder kalitni rad etdi — u noto‘g‘ri yoki o‘chirilgan. Xodimlar AI yordamchidan foydalana olmayapti. Yangi kalitni «Sozlamalar → AI yordamchi» da kiriting.',
  },
  quota: {
    title: 'O‘z AI kalitingizning limiti tugadi',
    body: 'Provayder hisobida kvota yoki to‘lov tugagan. Xodimlar AI yordamchidan foydalana olmayapti. Provayder hisobini to‘ldiring yoki Cleanet kalitiga o‘ting.',
  },
  model: {
    title: 'O‘z AI kalitingizdagi model topilmadi',
    body: 'Sozlamadagi model nomi noto‘g‘ri. Xodimlar AI yordamchidan foydalana olmayapti. Model nomini «Sozlamalar → AI yordamchi» da tuzating.',
  },
};

/** Sarf qaysi kalitdan: Cleanet (`platform`) yoki korxonaning o'zi (`own`). */
export type AiKeySource = LlmConfig['keySource'];

/** Xodimning bugungi AI holati (`GET /ai/assistant/usage/me`). */
export type AiQuotaView = {
  enabled: boolean;
  usedToday: number;
  /** `null` — cheklanmagan, 0 — lavozimga AI yo'q. */
  dailyLimit: number | null;
  scope: 'role' | 'platform' | null;
  /** Hozir savol berib bo'lmaydi — sababi. */
  block: AiLimitBlock | null;
  isOwner: boolean;
};

export type AiUsageRow = {
  companyId: string;
  companyName: string;
  questions: number;
  /** Bugungi (Toshkent) savollar — kunlik chegaraga yaqinligini ko‘rsatish. */
  todayQuestions: number;
  /** Token va $ — faqat Cleanet kalitidagi sarf (o'z kalitiniki kirmaydi). */
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** O‘z kaliti — oylik $ sug‘urtasi ishlamaydi. */
  ownKey: boolean;
  /** Super admin AI ni o‘chirgan. */
  aiEnabled: boolean;
  /** Korxonaga alohida berilgan oylik $ (`null` — platformaniki). */
  monthlyUsd: number | null;
  /**
   * Kanal bo'yicha (2026-12-07): xodimlar (chat, ovoz), mijoz boti va
   * Instagram (`AI_CUSTOMER_BOT_USER_ID`), haftalik xulosa
   * (`AI_SYSTEM_USER_ID`, savol emas). $ — Cleanet kalitida; yig'indisi
   * `costUsd` ga teng.
   */
  channels: Record<AiUsageChannel, { questions: number; costUsd: number }>;
};

export type AiUsageChannel = 'staff' | 'bot' | 'system';

/** Rahbar ko‘radigan sarf — $ emas, ulush va savollar (Cleanet narxi ichki). */
export type CompanyAiUsageView = {
  month: string;
  enabled: boolean;
  ownKey: boolean;
  /** Oylik hisobning ishlatilgan ulushi, %; hisob yo‘q / narx noma‘lum — `null`. */
  budgetUsedPct: number | null;
  monthQuestions: number;
  todayQuestions: number;
  /** Bir kishiga kunlik platforma maksimumi (0 — cheklanmagan). */
  personCeiling: number;
  people: Array<{
    userId: string;
    name: string | null;
    role: string | null;
    todayQuestions: number;
    monthQuestions: number;
    /** Shu odamning amaldagi kunlik chegarasi; `null` — cheklanmagan. */
    dailyLimit: number | null;
  }>;
  /** Haftalik xulosa kabi tizim chaqiruvlari bo‘ldimi (savol emas). */
  systemCalls: boolean;
  /** Mijoz botidagi AI savollari — xodimlardan alohida. */
  customerBot: { todayQuestions: number; monthQuestions: number };
};

/**
 * AI sarfi: savoldan OLDIN chegara, javobdan KEYIN sanoq.
 *
 * Super admin chegaralanmaydi (platformaniki, sozlash va sinov uchun).
 * Keshdan berilgan javob sanalmaydi — u modelga bormaydi. Sanoq yozilmasa
 * javob yiqilmaydi: chegara — himoya, javobning sharti emas.
 * Qoidalar — `ai-usage-rules.ts` (uch qavat).
 */
@Injectable()
export class AiUsageService {
  private readonly logger = new Logger(AiUsageService.name);

  constructor(
    @InjectRepository(AiUsageDay)
    private readonly repo: Repository<AiUsageDay>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly platform: PlatformSettingsService,
    private readonly companyAi: CompanyAiSettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Bir kishiga kunlik maksimum: o'z kalitida yo'q, aks holda korxona → platforma. */
  private dailyUserFor(limits: AiLimits, control: CompanyAiControl): number {
    return personCeilingFor(control, limits.dailyUser);
  }

  /** Amaldagi oylik $: o‘z kalitida 0 (pul korxonaniki), aks holda korxona → platforma. */
  private monthlyUsdFor(limits: AiLimits, control: CompanyAiControl): number {
    return limitsForKeySource(
      { monthlyCompanyUsd: control.monthlyUsd ?? limits.monthlyCompanyUsd },
      control.ownKey ? 'own' : 'platform',
    ).monthlyCompanyUsd;
  }

  /**
   * Xodimning AI holati — chegara tekshiruvi ham, ekrandagi «Bugun 3 / 15»
   * ham SHU bitta hisobdan (ikkalasi bir-biriga zid gapirmasin).
   */
  async quota(user: AuthUser): Promise<AiQuotaView> {
    if (user.role === UserRole.SUPER_ADMIN || !user.companyId) {
      return {
        enabled: true,
        usedToday: 0,
        dailyLimit: null,
        scope: null,
        block: null,
        isOwner: false,
      };
    }
    const [{ limits }, control] = await Promise.all([
      this.platform.getAiLimits(),
      this.companyAi.control(user.companyId),
    ]);
    const today = businessDateKey(new Date());
    const monthStart = `${today.slice(0, 7)}-01`;
    const [row] = await this.repo.query<
      Array<{
        user_today: number;
        company_month_usd: number;
      }>
    >(
      `SELECT
         COALESCE(SUM(d.questions) FILTER (WHERE d.day = $3 AND d.user_id = $2), 0)::int AS user_today,
         COALESCE(SUM(d.cost_usd) FILTER (WHERE d.key_source = 'platform'), 0)::float AS company_month_usd
       FROM ai_usage_days d
       WHERE d.company_id = $1 AND d.day >= $4`,
      [user.companyId, this.userId(user), today, monthStart],
    );
    const ceiling = this.dailyUserFor(limits, control);
    const dailyLimit = personDailyLimit(user.role, control.roleLimits, ceiling);
    const usedToday = Number(row?.user_today ?? 0);
    const isOwner = user.role === UserRole.COMPANY_ADMIN;
    const block = control.enabled
      ? aiLimitBlock(
          {
            isOwner,
            personDaily: dailyLimit,
            monthlyUsd: this.monthlyUsdFor(limits, control),
          },
          {
            userToday: usedToday,
            companyMonthUsd: Number(row?.company_month_usd ?? 0),
          },
        )
      : null;
    return {
      enabled: control.enabled,
      usedToday,
      dailyLimit,
      scope: personDailyScope(user.role, control.roleLimits, ceiling),
      block,
      isOwner,
    };
  }

  async assertWithinLimits(user: AuthUser): Promise<void> {
    const q = await this.quota(user);
    if (!q.enabled) throw new AiDisabledException();
    if (q.block) {
      throw new HttpException(
        {
          message: AI_LIMIT_MESSAGES[q.block],
          code: 'AI_LIMIT',
          reason: q.block,
          // Ekran aniq aytsin: nechta, kim qo'ygan, kimga murojaat.
          limit: q.dailyLimit,
          used: q.usedToday,
          scope: q.scope,
          isOwner: q.isOwner,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Shu oydagi hisob tugaganmi — tizim chaqiruvlari (haftalik xulosa) uchun:
   * tugagan bo‘lsa model chaqirilmaydi, xulosa shablon bilan ketadi.
   */
  async budgetExhausted(companyId: string): Promise<boolean> {
    const [{ limits }, control] = await Promise.all([
      this.platform.getAiLimits(),
      this.companyAi.control(companyId),
    ]);
    const monthlyUsd = this.monthlyUsdFor(limits, control);
    if (!(monthlyUsd > 0)) return false;
    const month = businessDateKey(new Date()).slice(0, 7);
    const [row] = await this.repo.query<Array<{ usd: number }>>(
      `SELECT COALESCE(SUM(cost_usd), 0)::float AS usd FROM ai_usage_days
        WHERE company_id = $1 AND key_source = 'platform'
          AND day >= ($2 || '-01')::date`,
      [companyId, month],
    );
    return Number(row?.usd ?? 0) >= monthlyUsd;
  }

  /**
   * O'z kaliti provayderda yiqilsa — xodimga umumiy jumla, rahbarga sabab
   * (`ownKeyFailure`) va rahbarga bildirishnoma (kuniga bir marta). Cleanet
   * kalitidagi xato o'zgarmaydi.
   */
  ownKeyError(err: unknown, config: LlmConfig, user: AuthUser): unknown {
    const reason = llmFailureReason(err);
    if (config.keySource !== 'own' || !reason) return err;
    const view = ownKeyFailure(reason, user.role === UserRole.COMPANY_ADMIN);
    if (view.notify && user.companyId) {
      void this.notifyOwnKeyFailure(
        user.companyId,
        reason as Exclude<typeof reason, 'other'>,
      );
    }
    return new HttpException(
      { message: view.message, code: 'AI_OWN_KEY_FAILED', reason },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  /** Narxni hisoblaydi (jurnal uchun ham qaytaradi) va kunlik qatorni oshiradi. */
  async record(
    user: AuthUser,
    model: string,
    usage: LlmUsage | null,
    keySource: AiKeySource,
  ): Promise<number | null> {
    if (!user.companyId) {
      const { prices } = await this.platform.getAiLimits();
      return usage
        ? estimateCostUsd(usage, priceFor('chat', model, prices))
        : null;
    }
    return this.write(
      user.companyId,
      this.userId(user),
      1,
      'chat',
      model,
      usage,
      keySource,
    );
  }

  /**
   * Savolning yordamchi chaqiruvi — ovoz, qidiruv yoki yiqilgan javobning
   * reja chaqiruvlari: savol EMAS (savol javob bilan sanaladi), faqat pul.
   * Narx o'sha ISH va o'sha model bo'yicha (`priceFor`).
   */
  async recordSide(
    user: AuthUser,
    task: AiTask,
    model: string,
    usage: LlmUsage | null,
    keySource: AiKeySource,
  ): Promise<number | null> {
    if (!usage || !user.companyId) return null;
    return this.write(
      user.companyId,
      this.userId(user),
      0,
      task,
      model,
      usage,
      keySource,
    );
  }

  /**
   * Ovozli suhbat sarfi: savol EMAS (savollar `ask` da sanaladi). Narx tayyor
   * keladi — ovoz va matn tokeni to'rt xil narxda (`talkCostUsd`).
   */
  async recordTalk(
    user: Pick<AuthUser, 'companyId' | 'userId'>,
    model: string,
    delta: { usd: number; inputTokens: number; outputTokens: number },
    keySource: AiKeySource,
  ): Promise<void> {
    if (!user.companyId || !(delta.usd > 0)) return;
    await this.write(
      user.companyId,
      user.userId,
      0,
      'speech',
      model,
      { inputTokens: delta.inputTokens, outputTokens: delta.outputTokens },
      keySource,
      delta.usd,
    );
  }

  /**
   * Tizim chaqiruvi (haftalik xulosa): savol EMAS — `questions = 0`, faqat
   * token va pul. Aks holda bu sarf oylik $ hisobiga ko‘rinmasdi.
   */
  async recordSystem(
    companyId: string,
    model: string,
    usage: LlmUsage | null,
    keySource: AiKeySource,
  ): Promise<void> {
    if (!usage) return;
    await this.write(
      companyId,
      AI_SYSTEM_USER_ID,
      0,
      'chat',
      model,
      usage,
      keySource,
    );
  }

  /**
   * Mijoz botidagi AI javobi: SAVOL (rahbar «Mijoz boti» qatorida ko'radi),
   * lekin xodim emas — lavozim chegarasi va xodimlar ro'yxatiga kirmaydi.
   */
  async recordCustomerBot(
    companyId: string,
    model: string,
    usage: LlmUsage | null,
    keySource: AiKeySource,
  ): Promise<void> {
    await this.write(
      companyId,
      AI_CUSTOMER_BOT_USER_ID,
      1,
      'chat',
      model,
      usage,
      keySource,
    );
  }

  /** Mijozning ovozli xabarini eshitish: savol EMAS (javobi sanaladi), pul. */
  async recordCustomerBotSpeech(
    companyId: string,
    model: string,
    usage: LlmUsage | null,
    keySource: AiKeySource,
    /** Rasm tavsifi — suhbat modeli narxida (`chat`). */
    task: AiTask = 'speech',
  ): Promise<void> {
    if (!usage) return;
    await this.write(
      companyId,
      AI_CUSTOMER_BOT_USER_ID,
      0,
      task,
      model,
      usage,
      keySource,
    );
  }

  private async write(
    companyId: string,
    userId: string,
    questions: number,
    task: AiTask,
    model: string,
    usage: LlmUsage | null,
    keySource: AiKeySource,
    /** Narxi alohida hisoblangan sarf (ovozli suhbat). */
    knownUsd?: number,
  ): Promise<number | null> {
    const { prices } = await this.platform.getAiLimits();
    const cost =
      knownUsd ??
      (usage ? estimateCostUsd(usage, priceFor(task, model, prices)) : null);
    try {
      const [row] = await this.repo.query<Array<{ month_usd: number }>>(
        `WITH up AS (
           INSERT INTO ai_usage_days
             (company_id, user_id, day, questions, input_tokens, output_tokens, cost_usd, key_source)
           VALUES ($1, $2, $3, $7, $4, $5, $6, $8)
           ON CONFLICT (company_id, user_id, day, key_source) DO UPDATE SET
             questions = ai_usage_days.questions + EXCLUDED.questions,
             input_tokens = ai_usage_days.input_tokens + EXCLUDED.input_tokens,
             output_tokens = ai_usage_days.output_tokens + EXCLUDED.output_tokens,
             cost_usd = ai_usage_days.cost_usd + EXCLUDED.cost_usd
           RETURNING id
         )
         SELECT COALESCE(SUM(cost_usd), 0)::float AS month_usd
           FROM ai_usage_days
          WHERE company_id = $1 AND key_source = 'platform'
            AND day >= date_trunc('month', $3::date)`,
        [
          companyId,
          userId,
          businessDateKey(new Date()),
          usage?.inputTokens ?? 0,
          usage?.outputTokens ?? 0,
          cost ?? 0,
          questions,
          keySource,
        ],
      );
      // CTE yangilanishi tashqi SELECT ga ko‘rinmaydi — bu qiymat SHU
      // sarfdan OLDINGI oy jami.
      // O'z kalitidagi sarf Cleanet hisobiga kirmaydi — 80/100% xabari yo'q.
      if (keySource === 'platform' && cost && cost > 0) {
        const before = Number(row?.month_usd ?? 0);
        await this.notifyBudget(companyId, before, before + cost);
      }
    } catch (err) {
      this.logger.warn(`AI sarfi yozilmadi: ${String(err)}`);
    }
    return cost;
  }

  /**
   * 80% va 100% — rahbarga, oyiga bir marta (claim kaliti). Xato javobni
   * yiqitmaydi.
   */
  private async notifyBudget(
    companyId: string,
    beforeUsd: number,
    afterUsd: number,
  ): Promise<void> {
    try {
      const [{ limits }, control] = await Promise.all([
        this.platform.getAiLimits(),
        this.companyAi.control(companyId),
      ]);
      const crossed = aiBudgetCrossed(
        beforeUsd,
        afterUsd,
        this.monthlyUsdFor(limits, control),
      );
      if (!crossed) return;
      const month = businessDateKey(new Date()).slice(0, 7);
      const type =
        crossed === 'warn' ? 'ai_budget_warning' : 'ai_budget_exhausted';
      try {
        await this.reminderRepo.insert({
          companyId,
          reminderKey: `aiBudget:${crossed}:${companyId}:${month}`,
        });
      } catch {
        return; // allaqachon yuborilgan
      }
      const owners: Array<{ id: string }> = await this.repo.query(
        `SELECT id FROM users
          WHERE company_id = $1 AND is_active = true AND role = 'company_admin'`,
        [companyId],
      );
      if (owners.length === 0) return;
      const title =
        crossed === 'warn'
          ? 'AI hisobining 80% ishlatildi'
          : 'Shu oydagi AI hisobi tugadi';
      const body =
        crossed === 'warn'
          ? 'Hisob tugasa xodimlar oy oxirigacha AI yordamchidan foydalana olmaydi, siz foydalanaverasiz. Batafsil — «Sozlamalar → AI yordamchi».'
          : 'Xodimlar oy oxirigacha AI yordamchidan foydalana olmaydi, siz foydalanaverasiz. Hisobni oshirish uchun Cleanet bilan bog‘laning.';
      await this.notifications.deliver(
        companyId,
        owners.map((o) => ({
          recipientId: o.id,
          category: NotificationCategory.SYSTEM,
          type,
          title,
          body,
          data: { msg: type, url: '/settings?tab=company-ai' },
        })),
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(`AI hisobi xabari yuborilmadi: ${String(err)}`);
    }
  }

  /**
   * Korxonaning O'Z kaliti provayderda rad etildi — rahbarga, sabab bo'yicha
   * kuniga BIR marta (claim kaliti). Xodim buni tuzata olmaydi, rahbar esa
   * xabarsiz qolsa AI «indamay» ishlamay turardi. Xato so'rovni yiqitmaydi.
   */
  async notifyOwnKeyFailure(
    companyId: string,
    reason: Exclude<LlmFailureReason, 'other'>,
  ): Promise<void> {
    try {
      const day = businessDateKey(new Date());
      try {
        await this.reminderRepo.insert({
          companyId,
          reminderKey: `aiOwnKey:${reason}:${companyId}:${day}`,
        });
      } catch {
        return; // bugun allaqachon yuborilgan
      }
      const owners: Array<{ id: string }> = await this.repo.query(
        `SELECT id FROM users
          WHERE company_id = $1 AND is_active = true AND role = 'company_admin'`,
        [companyId],
      );
      if (owners.length === 0) return;
      const msg = `ai_own_key_failed_${reason}` as const;
      const text = OWN_KEY_FAILURE_TEXT[reason];
      await this.notifications.deliver(
        companyId,
        owners.map((o) => ({
          recipientId: o.id,
          category: NotificationCategory.SYSTEM,
          type: 'ai_own_key_failed',
          title: text.title,
          body: text.body,
          data: { msg, url: '/settings?tab=company-ai' },
        })),
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(`O‘z kaliti xabari yuborilmadi: ${String(err)}`);
    }
  }

  /**
   * Cleanet kaliti rad etildi (`LlmClient` → hodisa) — super adminlarga,
   * provayder × sabab bo'yicha kuniga bir marta: bepul tarifda 429 har
   * daqiqada qaytishi mumkin, har biriga xabar shovqin bo'lardi.
   */
  @OnEvent(AI_PLATFORM_KEY_FAILED_EVENT, { async: true })
  async onPlatformKeyFailed(e: AiPlatformKeyFailedEvent): Promise<boolean> {
    try {
      const admins: Array<{ id: string; company_id: string }> =
        await this.repo.query(
          `SELECT id, company_id FROM users
            WHERE role = $1 AND is_active = true`,
          [UserRole.SUPER_ADMIN],
        );
      const platformCompanyId = admins[0]?.company_id;
      if (!platformCompanyId) return false;
      const day = businessDateKey(new Date());
      try {
        await this.reminderRepo.insert({
          companyId: platformCompanyId,
          // Ovoz chegarasi yozma AI ogohlantirishini shu kunga yutib yubormasin.
          reminderKey: `aiPlatformKey:${e.provider}:${e.reason}${e.model === TALK_MODEL ? ':talk' : ''}${e.balance ? ':balance' : ''}:${day}`,
        });
      } catch {
        return false; // bugun allaqachon yuborilgan
      }
      const text = platformKeyFailureText(
        e.provider,
        e.model,
        e.reason,
        e.balance,
      );
      await this.notifications.deliver(
        platformCompanyId,
        admins
          .filter((a) => a.company_id === platformCompanyId)
          .map((a) => ({
            recipientId: a.id,
            category: NotificationCategory.SYSTEM,
            type: 'ai_platform_key_failed',
            title: text.title,
            body: text.body,
            data: { url: '/settings?tab=platform-ai' },
          })),
        [],
        null,
      );
      return true;
    } catch (err) {
      this.logger.warn(`Cleanet AI kaliti xabari yuborilmadi: ${String(err)}`);
      return false;
    }
  }

  /** Rahbar: shu oy kim qancha so‘radi va hisobning qancha qismi ketdi. */
  async companyUsage(companyId: string): Promise<CompanyAiUsageView> {
    const today = businessDateKey(new Date());
    const month = today.slice(0, 7);
    const [{ limits, prices }, control] = await Promise.all([
      this.platform.getAiLimits(),
      this.companyAi.control(companyId),
    ]);
    const rows = await this.repo.query<
      Array<{
        user_id: string;
        name: string | null;
        role: string | null;
        today_q: number;
        month_q: number;
      }>
    >(
      `SELECT d.user_id, u.full_name AS name, u.role::text AS role,
              SUM(CASE WHEN d.day = $2::date THEN d.questions ELSE 0 END)::int AS today_q,
              SUM(d.questions)::int AS month_q
         FROM ai_usage_days d
         LEFT JOIN users u ON u.id = d.user_id
        WHERE d.company_id = $1 AND d.day >= ($3 || '-01')::date
        GROUP BY d.user_id, u.full_name, u.role
        ORDER BY month_q DESC`,
      [companyId, today, month],
    );
    const [money] = await this.repo.query<Array<{ usd: number }>>(
      `SELECT COALESCE(SUM(cost_usd), 0)::float AS usd FROM ai_usage_days
        WHERE company_id = $1 AND key_source = 'platform'
          AND day >= ($2 || '-01')::date`,
      [companyId, month],
    );
    const monthlyUsd = this.monthlyUsdFor(limits, control);
    const config = control.ownKey
      ? null
      : await this.platform.getLlmConfig().catch(() => null);
    // Narxi noma’lum model: $ 0 bo‘lib turadi — «0%» yolg‘on bo‘lardi.
    const priced = config
      ? priceFor('chat', config.model, prices) != null
      : false;
    const share = priced
      ? aiBudgetShare(Number(money?.usd ?? 0), monthlyUsd)
      : null;

    const people = rows
      // Tizim qatori va savolsiz qatorlar (faqat ovoz yoki yiqilgan javob
      // sarfi) — odamlar ro‘yxatida «0 ta» bo‘lib turmasin.
      .filter(
        (r) =>
          r.user_id !== AI_SYSTEM_USER_ID &&
          r.user_id !== AI_CUSTOMER_BOT_USER_ID &&
          Number(r.month_q) > 0,
      )
      .map((r) => ({
        userId: r.user_id,
        name: r.name,
        role: r.role,
        todayQuestions: Number(r.today_q),
        monthQuestions: Number(r.month_q),
        dailyLimit: r.role
          ? personDailyLimit(
              r.role,
              control.roleLimits,
              this.dailyUserFor(limits, control),
            )
          : null,
      }));
    return {
      month,
      enabled: control.enabled,
      ownKey: control.ownKey,
      budgetUsedPct: share == null ? null : Math.round(share * 100),
      monthQuestions: people.reduce((s, p) => s + p.monthQuestions, 0),
      todayQuestions: people.reduce((s, p) => s + p.todayQuestions, 0),
      personCeiling: this.dailyUserFor(limits, control),
      people,
      systemCalls: rows.some((r) => r.user_id === AI_SYSTEM_USER_ID),
      customerBot: (() => {
        const bot = rows.find((r) => r.user_id === AI_CUSTOMER_BOT_USER_ID);
        return {
          todayQuestions: Number(bot?.today_q ?? 0),
          monthQuestions: Number(bot?.month_q ?? 0),
        };
      })(),
    };
  }

  /** Super admin: oy bo'yicha korxonalar sarfi (ko'pdan kamga). */
  async monthly(month?: string): Promise<{
    month: string;
    today: string;
    rows: AiUsageRow[];
  }> {
    const today = businessDateKey(new Date());
    const key = /^\d{4}-\d{2}$/.test(month ?? '')
      ? (month as string)
      : today.slice(0, 7);
    const { prices } = await this.platform.getAiLimits();
    const mainModel = (await this.platform.getLlmConfig().catch(() => null))
      ?.model;
    const mainPrice = mainModel ? priceFor('chat', mainModel, prices) : null;
    // Bir korxona × kanal — bitta qator; `ch` ifodasi bitta joyda.
    const rows = await this.repo.query<
      Array<{
        company_id: string;
        company_name: string;
        ch: AiUsageChannel;
        questions: number;
        today_questions: number;
        input_tokens: string;
        output_tokens: string;
        cost_usd: number;
        own_key: boolean;
        ai_enabled: boolean;
      }>
    >(
      `SELECT u.company_id, c.name AS company_name,
              CASE WHEN u.user_id = $3 THEN 'bot'
                   WHEN u.user_id = $4 THEN 'system'
                   ELSE 'staff' END AS ch,
              SUM(u.questions)::int AS questions,
              SUM(CASE WHEN u.day = $2::date THEN u.questions ELSE 0 END)::int
                AS today_questions,
              COALESCE(SUM(u.input_tokens) FILTER (WHERE u.key_source = 'platform'), 0)::bigint AS input_tokens,
              COALESCE(SUM(u.output_tokens) FILTER (WHERE u.key_source = 'platform'), 0)::bigint AS output_tokens,
              COALESCE(SUM(u.cost_usd) FILTER (WHERE u.key_source = 'platform'), 0)::float AS cost_usd,
              (c.ai_key_source = 'own') AS own_key,
              c.ai_enabled
         FROM ai_usage_days u
         JOIN companies c ON c.id = u.company_id
        WHERE u.day >= ($1 || '-01')::date
          AND u.day < (($1 || '-01')::date + interval '1 month')
        GROUP BY u.company_id, c.name, c.ai_key_source, c.ai_enabled, 3`,
      [key, today, AI_CUSTOMER_BOT_USER_ID, AI_SYSTEM_USER_ID],
    );
    const byCompany = new Map<string, AiUsageRow>();
    for (const r of rows) {
      const inputTokens = Number(r.input_tokens);
      const outputTokens = Number(r.output_tokens);
      const stored = Number(r.cost_usd);
      // Narx keyin kiritilgan bo‘lsa eski qatorlar 0 $ bo‘lib qolmasin —
      // asosiy model narxi bilan TAXMIN. Faqat hech narsa narxlanmagan
      // qatorda: aks holda saqlangan (model bo‘yicha aniq) summa ustun —
      // bir qatorda turli modellar (asosiy + Gemini ovozi) aralash.
      const estimated =
        stored === 0 && mainPrice && inputTokens + outputTokens > 0
          ? estimateCostUsd({ inputTokens, outputTokens }, mainPrice)
          : null;
      const cost = estimated ?? stored;
      const row: AiUsageRow = byCompany.get(r.company_id) ?? {
        companyId: r.company_id,
        companyName: r.company_name,
        questions: 0,
        todayQuestions: 0,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        ownKey: Boolean(r.own_key),
        aiEnabled: r.ai_enabled !== false,
        monthlyUsd: null,
        channels: {
          staff: { questions: 0, costUsd: 0 },
          bot: { questions: 0, costUsd: 0 },
          system: { questions: 0, costUsd: 0 },
        },
      };
      row.questions += Number(r.questions);
      row.todayQuestions += Number(r.today_questions);
      row.inputTokens += inputTokens;
      row.outputTokens += outputTokens;
      row.costUsd += cost;
      row.channels[r.ch].questions += Number(r.questions);
      row.channels[r.ch].costUsd += cost;
      byCompany.set(r.company_id, row);
    }
    // Chegara tekshiruvi bilan BIR hisob (`control` → `inheritLimit`):
    // ekranda bir raqam, amalda boshqasi bo'lmasin. Korxonalar oz — so'rov arzon.
    const out = [...byCompany.values()];
    await Promise.all(
      out.map(async (r) => {
        r.monthlyUsd = (await this.companyAi.control(r.companyId)).monthlyUsd;
      }),
    );
    out.sort((a, b) => b.costUsd - a.costUsd || b.questions - a.questions);
    return { month: key, today, rows: out };
  }

  private userId(user: AuthUser): string {
    return user.userId || user.sub;
  }
}
