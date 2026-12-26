import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CustomerBotAiMessage,
  type CustomerBotAiOutcome,
} from '../../entities/customer-bot-ai-message.entity';
import { CompanyAiSettingsService } from '../ai-assistant/company-ai/company-ai-settings.service';
import { AiUsageService } from '../ai-assistant/llm/ai-usage.service';
import { llmFailureReason } from '../ai-assistant/llm/llm-errors';
import { SpeechToTextService } from '../ai-assistant/speech-to-text.service';
import { LlmClient } from '../ai-assistant/llm/llm.client';
import type {
  LlmConfig,
  LlmTurn,
  LlmUsage,
} from '../ai-assistant/llm/llm.types';
import {
  CustomerBotAiBridge,
  type CustomerBotAiAnswer,
  type CustomerBotAiQuestion,
  type CustomerPhotoInput,
  type CustomerVoiceInput,
  type LeadBriefInput,
} from '../telegram-bot/customer-bot-ai.bridge';
import {
  briefPrompt,
  briefSchema,
  briefTranscript,
  judgeBrief,
  type LeadBrief,
} from './lead-brief-rules';
import {
  CUSTOMER_AI_HISTORY_TURNS,
  CUSTOMER_AI_LOG_DAYS,
  CUSTOMER_AI_RETRYABLE,
  CUSTOMER_AI_SALVAGEABLE,
  withoutBadSentences,
  type RawCustomerAiReply,
  CUSTOMER_AI_RETRY_MIN_MS,
  CUSTOMER_AI_TIMEOUT_MS,
  CUSTOMER_AI_TOTAL_BUDGET_MS,
  customerAiLimitBlock,
  customerAiSchema,
  detectReplyLang,
  type ReplyLang,
  dialogNote,
  fallbackReplyLang,
  historyAnswerText,
  judgeCustomerAnswer,
  openRequestNoted,
  retryInstruction,
  systemPrompt,
} from './customer-bot-ai-rules';
import {
  CUSTOMER_PHOTO_MAX_BYTES,
  CUSTOMER_PHOTO_PROMPT,
  hasPhotoNote,
  imageMimeOf,
  photoNote,
  withoutPhotoNote,
} from './customer-photo-rules';
import {
  CUSTOMER_VOICE_HINT,
  CUSTOMER_VOICE_MAX_BYTES,
  CustomerVoiceQuota,
  heardText,
} from './customer-voice-rules';

/**
 * Mijoz botidagi AI — MODEL tomoni: chegara, xotira, chaqiruv, tekshiruv,
 * sarf va jurnal. Bot bilan `CustomerBotAiBridge` orqali bog'lanadi.
 *
 * Model faqat `LlmClient` orqali (xodim yordamchisi bilan bir provayder va
 * kalit — `resolveLlmConfig`). Sarf `ai_usage_days` da «Mijoz boti» qatori
 * (`recordCustomerBot`). Hech qanday biznes jadvaliga YOZMAYDI — faqat o'z
 * jurnaliga (guard tekshiradi). Javob keshlanmaydi: unda shaxsiy ma'lumot.
 */
@Injectable()
export class CustomerBotAiService implements OnModuleInit {
  private readonly logger = new Logger(CustomerBotAiService.name);
  private readonly mediaQuota = {
    voice: new CustomerVoiceQuota(),
    photo: new CustomerVoiceQuota(),
  };

  constructor(
    private readonly bridge: CustomerBotAiBridge,
    private readonly companyAi: CompanyAiSettingsService,
    private readonly llm: LlmClient,
    private readonly usage: AiUsageService,
    @InjectRepository(CustomerBotAiMessage)
    private readonly repo: Repository<CustomerBotAiMessage>,
    private readonly speech: SpeechToTextService,
  ) {}

  onModuleInit(): void {
    this.bridge.register(
      (q) => this.answer(q),
      (q, detail) => this.log(q, 'skipped', null, null, detail),
      (v) => this.hear(v),
      (v) => this.look(v),
      (q) => this.brief(q),
    );
  }

  /**
   * Mijozning ovozli xabari → matn. Tartib muhim: avval chegara va kalit,
   * keyin yuklab olish — aks holda bitta chat ovoz bilan hisobni yeb qo'yadi.
   * Muvaffaqiyat jurnalga yozilmaydi (matn savol bo'lib `answer` da yoziladi),
   * muvaffaqiyatsizlik — sababi bilan (rahbar «Oxirgi savollar» da ko'radi).
   */
  async hear(v: CustomerVoiceInput): Promise<string | null> {
    return this.media(v, 'voice', async (config, audio) => {
      if (!config.speech) return 'ovoz uchun kalit sozlanmagan';
      if (audio.length > CUSTOMER_VOICE_MAX_BYTES) return 'fayl juda katta';
      const result = await this.speech.transcribe(config.speech, {
        audio,
        mimeType: v.mimeType,
        filename: 'voice.ogg',
        locale: v.locale === 'ru' ? 'ru' : 'uz-latn',
        hint: CUSTOMER_VOICE_HINT,
      });
      return { ...result, text: heardText(result.text), task: 'speech' };
    });
  }

  /** Mijozning rasmi → bir gapli tavsif (`customer-photo-rules.ts`). */
  async look(v: CustomerPhotoInput): Promise<string | null> {
    return this.media(v, 'photo', async (config, image) => {
      const mimeType = imageMimeOf(image);
      if (!mimeType) return 'rasm turi noma’lum';
      if (image.length > CUSTOMER_PHOTO_MAX_BYTES) return 'fayl juda katta';
      const result = await this.speech.describeImage(config, {
        image,
        mimeType,
        prompt: CUSTOMER_PHOTO_PROMPT,
      });
      if (!result) return 'rasm uchun Gemini kaliti yo‘q';
      return { ...result, text: photoNote(result.text), task: 'chat' };
    });
  }

  /** Ovoz va rasm uchun bitta tartib: chegara → kalit → kvota → fayl → model. */
  private async media(
    v: CustomerPhotoInput,
    kind: 'voice' | 'photo',
    run: (
      config: LlmConfig,
      file: Buffer,
    ) => Promise<
      | string
      | {
          text: string | null;
          model: string;
          usage: LlmUsage | null;
          task: 'speech' | 'chat';
        }
    >,
  ): Promise<string | null> {
    const row = {
      ...v,
      question: kind === 'voice' ? '🎤 Ovozli xabar' : '🖼 Rasm',
    };
    const skip = async (detail: string) => {
      await this.log(row, 'skipped', null, null, `${kind}: ${detail}`);
      return null;
    };
    const block = customerAiLimitBlock({
      linked: !!v.customerId || v.channel === 'instagram',
      ...(await this.countsToday(v.companyId, v.chatId)),
    });
    if (block) return skip('kunlik savol chegarasi');
    let config: LlmConfig | null;
    try {
      config = await this.companyAi.resolveLlmConfig(
        v.companyId,
        v.channel === 'instagram' ? 'instagram_ai' : 'customer_bot_ai',
      );
    } catch (err) {
      return skip(errText(err));
    }
    if (!config) return skip('AI sozlanmagan');
    // Kaliti yo'q bo'lsa fayl ham yuklanmaydi.
    const hasKey =
      kind === 'voice'
        ? !!config.speech
        : config.provider === 'gemini' || config.speech?.provider === 'gemini';
    if (!hasKey) {
      return skip(
        kind === 'voice'
          ? 'ovoz uchun kalit sozlanmagan'
          : 'rasm uchun Gemini kaliti yo‘q',
      );
    }
    if (
      config.keySource === 'platform' &&
      (await this.usage.budgetExhausted(v.companyId).catch(() => false))
    ) {
      return skip('oylik AI hisobi tugagan');
    }
    if (!this.mediaQuota[kind].take(v.companyId, v.chatId)) {
      return skip('kunlik chegara');
    }
    try {
      const file = await v.load();
      if (!file?.length) return await skip('fayl yuklanmadi');
      const result = await run(config, file);
      if (typeof result === 'string') return await skip(result);
      await this.usage.recordCustomerBotSpeech(
        v.companyId,
        result.model,
        result.usage,
        config.keySource,
        result.task,
      );
      return result.text ?? (await skip('aniqlanmadi'));
    } catch (err) {
      this.logger.warn(`Mijoz fayli o'qilmadi (${kind}) — ${String(err)}`);
      await this.log(row, 'failed', null, null, `${kind}: ${errText(err)}`);
      const reason = llmFailureReason(err);
      if (config.keySource === 'own' && reason && reason !== 'other') {
        await this.usage
          .notifyOwnKeyFailure(v.companyId, reason)
          .catch(() => undefined);
      }
      return null;
    }
  }

  async answer(q: CustomerBotAiQuestion): Promise<CustomerBotAiAnswer> {
    const block = customerAiLimitBlock({
      // Instagram yuboruvchisi noma'lum mehmon EMAS (profil, IGSID bor) —
      // mehmon chegarasi (5) jonli sinovda 5 javobdan keyin AI'ni o'chirgan.
      linked: !!q.customerId || q.facts.channel === 'instagram',
      ...(await this.countsToday(q.companyId, q.chatId)),
    });
    if (block) return 'limit';

    let config: LlmConfig | null;
    try {
      config = await this.companyAi.resolveLlmConfig(
        q.companyId,
        q.facts.channel === 'instagram' ? 'instagram_ai' : 'customer_bot_ai',
      );
    } catch (err) {
      // AI o'chiq (super admin) yoki o'z kaliti kiritilmagan — shablon.
      await this.log(q, 'skipped', null, null, `config: ${errText(err)}`);
      return null;
    }
    if (!config) {
      await this.log(q, 'skipped', null, null, 'config: AI sozlanmagan');
      return null;
    }
    // Cleanet kalitida oylik hisob tugagan — mijoz boti ham to'xtaydi.
    if (
      config.keySource === 'platform' &&
      (await this.usage.budgetExhausted(q.companyId).catch(() => false))
    ) {
      await this.log(
        q,
        'skipped',
        null,
        null,
        'budget: oylik AI hisobi tugagan',
      );
      return null;
    }

    const history = q.history ?? (await this.history(q.companyId, q.chatId));
    // Mijozning shu suhbatdagi so'zlari — raqam va manzil faqat shundan.
    // Javob OLMAGAN savollar ham (model yiqilgan bo'lsa ham mijoz aytgan
    // «2 ta, 3x4» izohdan yo'qolmasin).
    const allText =
      q.customerText != null
        ? `${q.customerText}\n${q.question}`
        : [
            ...(await this.customerWords(q.companyId, q.chatId)),
            q.question,
          ].join('\n');
    // Rasm tavsifi — AI taxmini: undagi «2 ta», «jun» mijoz aytgani emas.
    const customerText = withoutPhotoNote(allText);
    const question = withoutPhotoNote(q.question);
    const withPhoto = hasPhotoNote(q.question);
    // Avvalgi javoblarimiz allaqachon tekshirilgan (taxmin ham ichida).
    // Tavsifdagi sonni takrorlash mumkin, lekin narx hisobiga kirmaydi.
    const priorAnswers = [
      ...history.filter((h) => h.role === 'assistant').map((h) => h.text),
      ...(withPhoto ? [q.question] : []),
    ].join('\n');
    // Javob tili — shu xabardan; harf bo'lmasa («3x4?») suhbatdagi oxirgi
    // xabardan, u ham bo'lmasa bot tilidan.
    const before = history
      .filter((h) => h.role === 'user')
      .reduce<ReplyLang | null>(
        (prev, h) => detectReplyLang(withoutPhotoNote(h.text), prev) ?? prev,
        null,
      );
    const replyLang =
      detectReplyLang(question, before) ??
      before ??
      fallbackReplyLang(q.facts.locale);
    const note = dialogNote(question, history, q.facts);
    const startedAt = Date.now();
    let firstReject: string | null = null;
    let firstRejectDetail = '';
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const left = CUSTOMER_AI_TOTAL_BUDGET_MS - (Date.now() - startedAt);
        const timeoutMs = Math.min(CUSTOMER_AI_TIMEOUT_MS, left);
        const result = await this.llm.generateJson({
          llm: config,
          systemInstruction: systemPrompt(
            withPhoto ? { ...q.facts, photo: true } : q.facts,
            replyLang,
          ),
          // Qayta urinishda — nega rad etilgani (faqat modelga).
          userText: [q.question, note, firstReject]
            .filter(Boolean)
            .join('\n\n'),
          history,
          responseSchema: customerAiSchema(q.facts.services.map((s) => s.id)),
          maxOutputTokens: 2048,
          // O'ylovchi model uzun o'zbekcha javobni 12 s (standart) ga
          // sig'dira olmasdi — har savol «Vaqt tugadi» bo'lib yiqilardi.
          timeoutMs,
          // Bepul tarifda kvota model bo'yicha — 3 ta model rad etsa ham
          // keyingilari sinaladi (xodim chati kabi).
          loopBudgetMs: timeoutMs,
          // Mijoz savoli oddiy — chuqur o'ylash kerak emas (12 s → tezroq).
          lowThinking: true,
        });
        await this.usage.recordCustomerBot(
          q.companyId,
          result.model,
          result.usage,
          config.keySource,
        );
        const raw: RawCustomerAiReply = result.data ?? {};
        const judge = (r: RawCustomerAiReply) =>
          judgeCustomerAnswer(
            r,
            q.facts,
            question,
            customerText,
            priorAnswers,
            replyLang,
            attempt === 0,
          );
        const judged = judge(raw);
        if ('reply' in judged) {
          await this.log(
            q,
            'answered',
            // Rahbar jurnalda mijozga ketgan javob deb o'ylamasin.
            `${q.facts.draft ? '(Operator uchun qoralama) ' : ''}${historyAnswerText(judged.reply, replyLang === 'ru' ? 'ru' : 'uz')}`,
            judged.reply.intent,
            firstReject ? `retried: ${firstRejectDetail}` : null,
          );
          return { ...judged.reply, lang: replyLang };
        }
        const detail = `${judged.reject}${judged.detail ? `: ${judged.detail}` : ''}`;
        this.logger.warn(`Mijoz boti AI: javob rad etildi — ${detail}`);
        const canRetry =
          attempt === 0 &&
          CUSTOMER_AI_RETRYABLE.includes(judged.reject) &&
          CUSTOMER_AI_TOTAL_BUDGET_MS - (Date.now() - startedAt) >=
            CUSTOMER_AI_RETRY_MIN_MS;
        if (!canRetry) {
          // Ochiq so'rovga o'zgarish — tayyor ROST gap ustun: yolg'on gapi
          // kesilgan javobdan «yana bo'lsa yozing» qolib, mijoz «manzilim
          // yetib bordimi?» deb qolardi (jonli sinov, 2026-12-26).
          const noted =
            judged.reject === 'claim'
              ? openRequestNoted(result.data ?? {}, q.facts, replyLang)
              : null;
          const saved =
            !noted &&
            typeof raw.answer === 'string' &&
            CUSTOMER_AI_SALVAGEABLE.includes(judged.reject)
              ? withoutBadSentences(raw.answer, judged.reject, (answer) =>
                  judge({ ...raw, answer }),
                )
              : null;
          if (saved && 'reply' in saved) {
            await this.log(
              q,
              'answered',
              historyAnswerText(saved.reply, replyLang === 'ru' ? 'ru' : 'uz'),
              saved.reply.intent,
              `trimmed: ${detail}`,
            );
            return { ...saved.reply, lang: replyLang };
          }
          if (noted) {
            await this.log(
              q,
              'answered',
              noted.answer,
              noted.intent,
              `template: ${detail}`,
            );
            return { ...noted, lang: replyLang };
          }
          await this.log(
            q,
            'rejected',
            null,
            null,
            firstReject ? `${firstRejectDetail} → ${detail}` : detail,
          );
          return null;
        }
        firstReject = retryInstruction(judged.reject, judged.detail);
        firstRejectDetail = detail;
      }
      return null;
    } catch (err) {
      this.logger.warn(`Mijoz boti AI: model xatosi — ${String(err)}`);
      await this.log(q, 'failed', null, null, `model: ${errText(err)}`);
      const reason = llmFailureReason(err);
      if (config.keySource === 'own' && reason && reason !== 'other') {
        await this.usage
          .notifyOwnKeyFailure(q.companyId, reason)
          .catch(() => undefined);
      }
      return null;
    }
  }

  /**
   * Operatorga: yozishma → qoralama va mazmun. Mijozning kunlik chegarasiga
   * kirmaydi (u savol bermagan), lekin sarf va oylik hisob — shu yerda.
   */
  async brief(q: LeadBriefInput): Promise<LeadBrief | null> {
    const config = await this.companyAi
      .resolveLlmConfig(q.companyId, 'customer_bot_ai')
      .catch(() => null);
    if (!config) return null;
    if (
      config.keySource === 'platform' &&
      (await this.usage.budgetExhausted(q.companyId).catch(() => false))
    )
      return null;
    const result = await this.llm.generateJson({
      llm: config,
      systemInstruction: briefPrompt(q.services, q.locale, q.now),
      userText: `YOZISHMA:\n<<<\n${briefTranscript(q.rows)}\n>>>`,
      responseSchema: briefSchema(q.services.map((s) => s.id)),
      maxOutputTokens: 1024,
      timeoutMs: CUSTOMER_AI_TIMEOUT_MS,
      loopBudgetMs: CUSTOMER_AI_TIMEOUT_MS,
      lowThinking: true,
    });
    await this.usage.recordCustomerBot(
      q.companyId,
      result.model,
      result.usage,
      config.keySource,
    );
    return judgeBrief((result.data ?? {}) as object, q);
  }

  /** Rahbar uchun: oxirgi savollar va har birining natijasi/sababi. */
  async recent(companyId: string): Promise<CustomerBotAiRecentRow[]> {
    const rows = await this.repo.find({
      where: { companyId },
      order: { createdAt: 'DESC' },
      take: 15,
      select: ['id', 'question', 'answer', 'outcome', 'detail', 'createdAt'],
    });
    return rows.map((r) => ({
      id: r.id,
      question: r.question,
      answer: r.answer,
      outcome: r.outcome,
      detail: r.detail,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * «AI suhbatlar» sahifasi: mijoz (chat) bo'yicha suhbatlar — oxirgi xabar,
   * nechta xabar va nechtasiga AI javob bera olmagan. Jurnal 30 kun
   * saqlanadi, shuning uchun ro'yxat ham shuncha. Mijoz nomi chatga ulangan
   * oxirgi mijozdan (mehmon — `null`).
   */
  async conversations(
    companyId: string,
    opts: { unanswered?: boolean; search?: string },
  ): Promise<CustomerBotAiConversationRow[]> {
    const search = opts.search?.trim().slice(0, 60) || null;
    const rows = await this.repo.query<
      Array<{
        chat_id: string;
        total: number;
        unanswered: number;
        last_at: Date;
        last_question: string;
        last_outcome: CustomerBotAiOutcome;
        customer_id: string | null;
        full_name: string | null;
        phone_number: string | null;
      }>
    >(
      `WITH agg AS (
         SELECT chat_id,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE outcome <> 'answered')::int AS unanswered,
                MAX(created_at) AS last_at
           FROM customer_bot_ai_messages
          WHERE company_id = $1
          GROUP BY chat_id
       ), last AS (
         SELECT DISTINCT ON (chat_id) chat_id, question, outcome
           FROM customer_bot_ai_messages
          WHERE company_id = $1
          ORDER BY chat_id, created_at DESC
       ), who AS (
         SELECT DISTINCT ON (chat_id) chat_id, customer_id
           FROM customer_bot_ai_messages
          WHERE company_id = $1 AND customer_id IS NOT NULL
          ORDER BY chat_id, created_at DESC
       )
       SELECT agg.chat_id, agg.total, agg.unanswered, agg.last_at,
              last.question AS last_question, last.outcome AS last_outcome,
              who.customer_id, c.full_name, c.phone_number
         FROM agg
         JOIN last ON last.chat_id = agg.chat_id
         LEFT JOIN who ON who.chat_id = agg.chat_id
         LEFT JOIN customers c ON c.id = who.customer_id AND c.company_id = $1
        WHERE ($2::boolean IS NOT TRUE OR agg.unanswered > 0)
          AND ($3::text IS NULL
               OR c.full_name ILIKE '%' || $3 || '%'
               OR c.phone_number ILIKE '%' || $3 || '%'
               OR EXISTS (SELECT 1 FROM customer_bot_ai_messages q
                           WHERE q.company_id = $1 AND q.chat_id = agg.chat_id
                             AND q.question ILIKE '%' || $3 || '%'))
        ORDER BY agg.last_at DESC
        LIMIT 100`,
      [companyId, opts.unanswered === true, search],
    );
    return rows.map((r) => ({
      chatId: r.chat_id,
      customerId: r.customer_id,
      customerName: r.full_name,
      customerPhone: r.phone_number,
      total: Number(r.total),
      unanswered: Number(r.unanswered),
      lastAt: new Date(r.last_at).toISOString(),
      lastQuestion: r.last_question,
      lastOutcome: r.last_outcome,
    }));
  }

  /**
   * Bitta suhbat — mijoz xabarlari va AI javoblari vaqt tartibida.
   * Texnik sabab (`detail`) faqat rahbarga: unda model xatosi matni bo'ladi.
   */
  async conversation(
    companyId: string,
    chatId: string,
    withDetail: boolean,
  ): Promise<CustomerBotAiConversationMessage[]> {
    const rows = await this.repo.find({
      where: { companyId, chatId },
      order: { createdAt: 'ASC' },
      take: 300,
      select: ['id', 'question', 'answer', 'outcome', 'detail', 'createdAt'],
    });
    return rows.map((r) => ({
      id: r.id,
      question: r.question,
      answer: r.answer,
      outcome: r.outcome,
      detail: withDetail ? r.detail : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * Oxirgi 24 soatdagi savollar (chegara «kunlik» — siljuvchi sutka:
   * mintaqasiz `created_at` bilan kun chegarasini hisoblash shart emas).
   * Chegaraga tushganlar sanalmaydi — ular model chaqirmagan.
   * Mijoz (chat) chegarasiga faqat JAVOB OLGAN savoli sanaladi: model
   * yiqilgani yoki javob rad etilgani bizdagi gap, mijozning savolini
   * yemasin. Korxona chegarasi esa har model chaqiruvini sanaydi — pul.
   */
  private async countsToday(
    companyId: string,
    chatId: string,
  ): Promise<{
    chatToday: number;
    chatAttempts: number;
    companyToday: number;
  }> {
    const [row] = await this.repo.query<
      Array<{
        chat_today: number;
        chat_attempts: number;
        company_today: number;
      }>
    >(
      `SELECT COUNT(*) FILTER (WHERE chat_id = $2 AND outcome = 'answered')::int AS chat_today,
              COUNT(*) FILTER (WHERE chat_id = $2)::int AS chat_attempts,
              COUNT(*)::int AS company_today
         FROM customer_bot_ai_messages
        WHERE company_id = $1 AND outcome NOT IN ('limit', 'skipped')
          AND created_at > now() - interval '24 hours'`,
      [companyId, chatId],
    );
    return {
      chatToday: Number(row?.chat_today ?? 0),
      chatAttempts: Number(row?.chat_attempts ?? 0),
      companyToday: Number(row?.company_today ?? 0),
    };
  }

  /**
   * Mijozning shu suhbatdagi (2 soat) BARCHA xabarlari — javob olgan-olmaganidan
   * qat'i nazar: raqam, manzil va karta izohi manbai.
   */
  private async customerWords(
    companyId: string,
    chatId: string,
  ): Promise<string[]> {
    const rows = await this.repo.query<Array<{ question: string }>>(
      `SELECT question FROM customer_bot_ai_messages
        WHERE company_id = $1 AND chat_id = $2
          AND created_at > now() - interval '2 hours'
        ORDER BY created_at DESC
        LIMIT $3`,
      [companyId, chatId, CUSTOMER_AI_HISTORY_TURNS * 2],
    );
    return rows.reverse().map((r) => r.question);
  }

  /** Shu chatning yaqin (2 soat) javob berilgan savollari — suhbat davomi. */
  private async history(companyId: string, chatId: string): Promise<LlmTurn[]> {
    const rows = await this.repo.query<
      Array<{ question: string; answer: string }>
    >(
      `SELECT question, answer FROM customer_bot_ai_messages
        WHERE company_id = $1 AND chat_id = $2 AND outcome = 'answered'
          AND created_at > now() - interval '2 hours'
        ORDER BY created_at DESC
        LIMIT $3`,
      [companyId, chatId, CUSTOMER_AI_HISTORY_TURNS],
    );
    return rows.reverse().flatMap((r) => [
      { role: 'user' as const, text: r.question },
      { role: 'assistant' as const, text: r.answer },
    ]);
  }

  private async log(
    q: Pick<
      CustomerBotAiQuestion,
      'companyId' | 'chatId' | 'customerId' | 'question'
    >,
    outcome: CustomerBotAiOutcome,
    answer: string | null,
    intent: string | null,
    detail: string | null,
  ): Promise<void> {
    try {
      await this.repo.insert({
        companyId: q.companyId,
        chatId: q.chatId,
        customerId: q.customerId,
        question: q.question,
        answer,
        intent,
        outcome,
        detail: detail?.slice(0, 400) ?? null,
      });
    } catch (err) {
      this.logger.warn(`Mijoz boti AI jurnali yozilmadi: ${String(err)}`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpired(): Promise<void> {
    await this.repo.query(
      `DELETE FROM customer_bot_ai_messages
        WHERE created_at < now() - ($1 || ' days')::interval`,
      [String(CUSTOMER_AI_LOG_DAYS)],
    );
  }
}

export type CustomerBotAiRecentRow = {
  id: string;
  question: string;
  answer: string | null;
  outcome: CustomerBotAiOutcome;
  detail: string | null;
  createdAt: string;
};

/** Xato matni — kalit sizib chiqmasin (Gemini xatosida URL'da `key=` bo'lishi mumkin). */
function errText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/key=[^&\s]+/gi, 'key=***').slice(0, 300);
}

export type CustomerBotAiConversationRow = {
  chatId: string;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  total: number;
  unanswered: number;
  lastAt: string;
  lastQuestion: string;
  lastOutcome: CustomerBotAiOutcome;
};

export type CustomerBotAiConversationMessage = {
  id: string;
  question: string;
  answer: string | null;
  outcome: CustomerBotAiOutcome;
  detail: string | null;
  createdAt: string;
};
