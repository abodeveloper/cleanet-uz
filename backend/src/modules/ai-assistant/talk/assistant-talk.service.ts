import { spokenUzbek } from '../spoken-uzbek';
import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource, type EntityManager } from 'typeorm';
import { UserRole } from '../../../common/enums';
import {
  AI_PLATFORM_KEY_FAILED_EVENT,
  type AiPlatformKeyFailedEvent,
} from '../../../common/events/ai-key.event';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import {
  businessDateKey,
  businessDateTimeLabel,
} from '../../../common/utils/business-time.util';
import { AiTalkSession } from '../../../entities/ai-talk-session.entity';
import {
  AiDisabledException,
  CompanyAiSettingsService,
} from '../company-ai/company-ai-settings.service';
import { AssistantPersonService } from '../assistant-person.service';
import { AiUsageService } from '../llm/ai-usage.service';
import { llmFailureReason } from '../llm/llm-errors';
import type { LlmConfig } from '../llm/llm.types';
import type { StartTalkDto, TalkBeatDto } from './dto';
import { GeminiLiveClient, TalkQuotaError } from './gemini-live.client';
import {
  TALK_BEAT_SECONDS,
  TALK_LOST_SECONDS,
  TALK_MODEL,
  talkCostUsd,
  talkSecondsLeft,
  talkSeed,
  talkSessionLeft,
  talkVoice,
  type TalkUsage,
} from './talk-rules';

export type TalkStatus = {
  ready: boolean;
  /** Jonli suhbat hozir ochiladi; aks holda — zaxira zanjir (`steps`). */
  live: boolean;
  /** Matnga aylantirish va o'qish sozlangan: gap → matn → javob → ovoz. */
  steps: boolean;
  secondsLeft: number;
  /** Google chegarasi tugagan — shu paytda yana ochiladi (ISO). */
  busyUntil: string | null;
};
export type TalkTicket = {
  id: string;
  interactionId: string;
  token: string;
  secondsLeft: number;
  beatSeconds: number;
};
export type TalkBeat = {
  ended: boolean;
  /**
   * Nega tugadi: `limit` — daqiqa yoki hisob; `replaced` — boshqa oynada yangisi
   * ochilgan; `closed` — uzoq jim qolib yopilgan (telefon qulflangan).
   */
  reason: 'limit' | 'replaced' | 'closed' | null;
  secondsLeft: number;
};

type Person = Pick<AuthUser, 'companyId' | 'userId'>;
/** Eski tokenlarda `userId` bo'sh bo'lishi mumkin — `sub` o'sha odam. */
const personOf = (u: AuthUser): Person => ({
  companyId: u.companyId,
  userId: u.userId || u.sub,
});
type OpenRow = { id: string; companyId: string; userId: string };

/**
 * Ikki belgi orasida hisoblanadigan eng uzun vaqt: server o'chib turgan soatlar
 * (deploy) xodimga gaplashgan vaqt bo'lib yozilmasin.
 */
const GAP_MAX_SECONDS = TALK_LOST_SECONDS + 60;

/**
 * AI bilan ovozli suhbat (2026-12-24). Brauzer Google bilan o'zi gaplashadi;
 * server suhbatni ochadi, vaqtini o'lchaydi, pulini hisobga yozadi va qachon
 * tugashini hal qiladi. Ulangan suhbatni server MAJBURAN uza olmaydi (`DELETE`
 * ham, ikkinchi ulanish ham sinalgan — ishlamaydi): oddiy brauzer `ended` ni
 * ko'rib o'zi uzadi, o'zgartirilgan brauzer esa qayta ulana olmaydi — token
 * qisqa, Google ulanishni 60 daqiqadan oshirmaydi.
 */
@Injectable()
export class AssistantTalkService {
  private readonly logger = new Logger(AssistantTalkService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly companyAi: CompanyAiSettingsService,
    private readonly usage: AiUsageService,
    private readonly live: GeminiLiveClient,
    private readonly events: EventEmitter2,
    private readonly people: AssistantPersonService,
  ) {}

  /** Tugma ko'rinsinmi: korxonaga daqiqa berilgan, kalit bor, AI yoqiq. */
  async status(user: AuthUser): Promise<TalkStatus> {
    const off: TalkStatus = {
      ready: false,
      live: false,
      steps: false,
      secondsLeft: 0,
      busyUntil: null,
    };
    if (!user.companyId) return off;
    const { talkMinutes } = await this.companyAi.control(user.companyId);
    if (talkMinutes <= 0) return off;
    const config = await this.companyAi
      .resolveLlmConfig(user.companyId)
      .catch(() => null);
    const steps = !!config?.speech && !!config.tts;
    if (!config || (!config.talk && !steps)) return off;
    const busy = config.talk ? this.pausedUntil(config.talk.apiKey) : null;
    return {
      ready: true,
      live: !!config.talk && !busy,
      steps,
      secondsLeft: talkSecondsLeft(
        talkMinutes,
        await this.usedToday(this.dataSource.manager, personOf(user)),
      ),
      busyUntil: busy?.toISOString() ?? null,
    };
  }

  /**
   * Chegarasi tugagan kalit → qachongacha. Xotirada: qayta ishga tushsa bitta
   * ortiqcha so'rov ketadi, xolos.
   */
  private readonly paused = new Map<
    string,
    { until: number; daily: boolean }
  >();

  private pausedUntil(apiKey: string): Date | null {
    const p = this.paused.get(apiKey);
    if (!p) return null;
    if (p.until > Date.now()) return new Date(p.until);
    this.paused.delete(apiKey);
    return null;
  }

  async start(dto: StartTalkDto, user: AuthUser): Promise<TalkTicket> {
    await this.usage.assertWithinLimits(user);
    const { config, minutes } = await this.require(user);
    const busy = this.pausedUntil(config.talk!.apiKey);
    if (busy) throw this.busyError(busy);
    // Bir odam — bitta suhbat: oldingisi (boshqa varaq, uzilib qolgani) yopiladi.
    await this.closeOpen(personOf(user));
    const left = talkSessionLeft(
      talkSecondsLeft(
        minutes,
        await this.usedToday(this.dataSource.manager, personOf(user)),
      ),
      0,
    );
    if (left <= 0) throw this.limitError(minutes);

    const { apiKey } = config.talk!;
    const person = await this.people.of(user);
    let interactionId: string;
    let token: string;
    try {
      interactionId = await this.live.open({
        apiKey,
        voice: talkVoice(dto.voice),
        locale: dto.locale,
        seed: spokenUzbek(talkSeed(dto.history) ?? '') || null,
        person,
      });
      token = await this.live.token(apiKey, interactionId);
    } catch (err) {
      throw this.providerError(err, config, user);
    }
    const saved = await this.dataSource.getRepository(AiTalkSession).save({
      companyId: user.companyId!,
      userId: personOf(user).userId,
      day: businessDateKey(new Date()),
      keySource: config.keySource,
      interactionId,
    });
    return {
      id: saved.id,
      interactionId,
      token,
      secondsLeft: left,
      beatSeconds: TALK_BEAT_SECONDS,
    };
  }

  /** «Tirikman» (va tugash): vaqt server soatidan, sarf oylik hisobga. */
  async beat(id: string, dto: TalkBeatDto, user: AuthUser): Promise<TalkBeat> {
    const { talkMinutes, enabled } = await this.companyAi.control(
      this.companyOf(user),
    );
    const quota = await this.usage.quota(user);
    // Kunlik SAVOL tugagani suhbatni uzmaydi — yordamchi o'zi «chegara tugadi»
    // deydi; oylik hisob va o'chirgich esa ovozni ham to'xtatadi.
    const blocked =
      !enabled ||
      quota.block === 'role_off' ||
      quota.block === 'company_monthly';
    const state = await this.settle(
      id,
      personOf(user),
      dto.usage ?? null,
      (row, used) => {
        const left = blocked
          ? 0
          : talkSessionLeft(talkSecondsLeft(talkMinutes, used), row.seconds);
        return { left, end: dto.end === true || left <= 0 };
      },
    );
    if (!state) {
      const reason = (await this.replaced(id, personOf(user)))
        ? 'replaced'
        : 'closed';
      return { ended: true, reason, secondsLeft: 0 };
    }
    if (state.ended) await this.forget(state.row, user.companyId);
    return {
      ended: state.ended,
      reason: state.ended && !dto.end ? 'limit' : null,
      secondsLeft: state.left,
    };
  }

  /** Aloqa uzildi — o'sha suhbatga qayta ulanish uchun yangi qisqa token. */
  async reconnect(id: string, user: AuthUser): Promise<{ token: string }> {
    const beat = await this.beat(id, {}, user);
    if (beat.ended) {
      throw new HttpException(
        { message: 'Suhbat tugagan. Yangisini boshlang.', code: 'TALK_ENDED' },
        HttpStatus.CONFLICT,
      );
    }
    const { config } = await this.require(user);
    const row = await this.dataSource
      .getRepository(AiTalkSession)
      .findOneByOrFail({ id, userId: personOf(user).userId });
    try {
      return {
        token: await this.live.token(config.talk!.apiKey, row.interactionId),
      };
    } catch (err) {
      throw this.providerError(err, config, user);
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async sweepCron(): Promise<void> {
    await this.sweep().catch((err) =>
      this.logger.warn(`Ovozli suhbatlarni yopish: ${String(err)}`),
    );
  }

  /**
   * Jim qolganlar (varaq yopildi, telefon o'chdi). Jim turgan oraliq ham
   * HISOBGA kiradi: aks holda «tirikman» demay gaplashish bepul bo'lardi.
   */
  async sweep(): Promise<number> {
    const rows = await this.openRows(
      `last_seen_at < now() - make_interval(secs => $1)`,
      [TALK_LOST_SECONDS],
    );
    for (const r of rows) await this.close(r);
    return rows.length;
  }

  private openRows(where: string, params: unknown[]): Promise<OpenRow[]> {
    return this.dataSource.query<OpenRow[]>(
      `SELECT id, company_id AS "companyId", user_id AS "userId"
         FROM ai_talk_sessions WHERE ended_at IS NULL AND ${where}`,
      params,
    );
  }

  /** Suhbatni hisoblab yopish — hamma yopilish yo'li shu yerdan. */
  private async close(row: OpenRow): Promise<void> {
    const done = await this.settle(row.id, row, null, () => ({
      left: 0,
      end: true,
    }));
    if (done) await this.forget(done.row, row.companyId);
  }

  /**
   * Bitta suhbat hisobi, qator qulfi ostida: ikki parallel «tirikman» bir
   * oraliqni ikki marta yozmaydi. Pul — jami narx minus oldin yozilgani.
   */
  private async settle(
    id: string,
    user: Person,
    reported: TalkUsage | null,
    decide: (
      row: { seconds: number },
      usedToday: number,
    ) => { left: number; end: boolean },
  ) {
    const result = await this.dataSource.transaction(async (m) => {
      const [row] = await m.query<
        Array<{
          interaction_id: string;
          key_source: LlmConfig['keySource'];
          seconds: number;
          cost_usd: string;
          input_tokens: string;
          output_tokens: string;
          elapsed: number;
        }>
      >(
        `SELECT interaction_id, key_source, seconds, cost_usd, input_tokens, output_tokens,
                LEAST($4, GREATEST(0, ROUND(EXTRACT(EPOCH FROM clock_timestamp() - last_seen_at))))::int AS elapsed
           FROM ai_talk_sessions
          WHERE id = $1 AND company_id = $2 AND user_id = $3 AND ended_at IS NULL
          FOR UPDATE`,
        [id, user.companyId, user.userId, GAP_MAX_SECONDS],
      );
      if (!row) return null;
      const seconds = row.seconds + Number(row.elapsed);
      // Jami son hech qachon kamaymaydi: eskirgan so'rov kech kelishi mumkin.
      const costUsd = Math.max(
        Number(row.cost_usd),
        talkCostUsd(reported, seconds),
      );
      const input = Math.max(
        Number(row.input_tokens),
        (reported?.textIn ?? 0) + (reported?.audioIn ?? 0),
      );
      const output = Math.max(
        Number(row.output_tokens),
        (reported?.textOut ?? 0) + (reported?.audioOut ?? 0),
      );
      await m.query(
        `UPDATE ai_talk_sessions
            SET seconds = $2, cost_usd = $3, input_tokens = $4, output_tokens = $5,
                last_seen_at = clock_timestamp()
          WHERE id = $1`,
        [id, seconds, costUsd, input, output],
      );
      const verdict = decide({ seconds }, await this.usedToday(m, user));
      if (verdict.end) {
        await m.query(
          `UPDATE ai_talk_sessions SET ended_at = clock_timestamp() WHERE id = $1`,
          [id],
        );
      }
      return {
        row: { interactionId: row.interaction_id },
        ended: verdict.end,
        left: verdict.left,
        keySource: row.key_source,
        delta: {
          usd: costUsd - Number(row.cost_usd),
          inputTokens: input - Number(row.input_tokens),
          outputTokens: output - Number(row.output_tokens),
        },
      };
    });
    if (result) {
      await this.usage.recordTalk(
        user,
        TALK_MODEL,
        result.delta,
        result.keySource,
      );
    }
    return result;
  }

  /** Shu suhbatdan keyin o'sha odam yangisini ochganmi. */
  private async replaced(id: string, user: Person): Promise<boolean> {
    const rows = await this.dataSource.query<unknown[]>(
      `SELECT 1 FROM ai_talk_sessions old
         JOIN ai_talk_sessions fresh
           ON fresh.company_id = old.company_id AND fresh.user_id = old.user_id
          AND fresh.started_at > old.started_at
        WHERE old.id = $1 AND old.company_id = $2 AND old.user_id = $3 LIMIT 1`,
      [id, user.companyId, user.userId],
    );
    return rows.length > 0;
  }

  private async usedToday(m: EntityManager, user: Person): Promise<number> {
    const [row] = await m.query<Array<{ used: number }>>(
      `SELECT COALESCE(SUM(seconds), 0)::int AS used FROM ai_talk_sessions
        WHERE company_id = $1 AND user_id = $2 AND day = $3`,
      [user.companyId, user.userId, businessDateKey(new Date())],
    );
    return Number(row?.used ?? 0);
  }

  private async closeOpen(user: Person): Promise<void> {
    const rows = await this.openRows(`company_id = $1 AND user_id = $2`, [
      user.companyId,
      user.userId,
    ]);
    for (const r of rows) await this.close(r);
  }

  private async forget(
    row: { interactionId: string },
    companyId: string | null | undefined,
  ): Promise<void> {
    const config = await this.companyAi
      .resolveLlmConfig(companyId)
      .catch(() => null);
    if (config?.talk) {
      await this.live.remove(config.talk.apiKey, row.interactionId);
    }
  }

  private companyOf(user: AuthUser): string {
    if (!user.companyId) throw new NotFoundException('Suhbat topilmadi');
    return user.companyId;
  }

  private async require(
    user: AuthUser,
  ): Promise<{ config: LlmConfig; minutes: number }> {
    const { talkMinutes } = await this.companyAi.control(this.companyOf(user));
    const config = await this.companyAi.resolveLlmConfig(user.companyId);
    if (talkMinutes <= 0) throw new AiDisabledException('plan');
    if (!config?.talk) {
      throw new HttpException(
        {
          message:
            config?.keySource === 'own' && user.role === UserRole.COMPANY_ADMIN
              ? 'Ovozli suhbat uchun «Sozlamalar → AI yordamchi» da o‘z Gemini kalitingizni kiriting.'
              : 'Ovozli suhbat hozircha ishlamaydi. Savolingizni yozib yuboring.',
          code: 'TALK_NOT_CONFIGURED',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { config, minutes: talkMinutes };
  }

  /**
   * Provayder rad etdi. O'z kalitida — odatdagi tushuntirish; Cleanet kalitida
   * xodim «hisobni to'ldiring» degan gapni ko'rmasin (u hech narsa qila
   * olmaydi): super adminga xabar ketadi, xodimga — yozib yuborish taklifi.
   */
  private providerError(
    err: unknown,
    config: LlmConfig,
    user: AuthUser,
  ): unknown {
    if (err instanceof TalkQuotaError && config.talk) {
      this.paused.set(config.talk.apiKey, err.limit);
      if (config.keySource !== 'own') this.tellPlatform('quota');
      return this.busyError(new Date(err.limit.until));
    }
    if (config.keySource === 'own') {
      return this.usage.ownKeyError(err, config, user);
    }
    const reason = llmFailureReason(err);
    if (reason && reason !== 'other') {
      this.tellPlatform(reason);
    }
    return new HttpException(
      {
        message:
          'Ovozli suhbatni hozir ochib bo‘lmadi. Savolingizni yozib yuboring yoki birozdan keyin qayta urinib ko‘ring.',
        code: 'TALK_UNAVAILABLE',
      },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  private tellPlatform(reason: AiPlatformKeyFailedEvent['reason']) {
    this.events.emit(AI_PLATFORM_KEY_FAILED_EVENT, {
      provider: 'gemini',
      model: TALK_MODEL,
      reason,
    } satisfies AiPlatformKeyFailedEvent);
  }

  private busyError(until: Date) {
    return new HttpException(
      {
        message: `Ovozli suhbatlarning hozirgi chegarasi tugadi, ${businessDateTimeLabel(until)} da yana ochiladi. Savolingizni yozing yoki mikrofon tugmasini bosib ayting.`,
        code: 'TALK_BUSY',
        busyUntil: until.toISOString(),
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private limitError(minutes: number) {
    return new HttpException(
      {
        message: `Bugungi ovozli suhbat vaqti tugadi (kuniga ${minutes} daqiqa). Savolingizni yozib yuboring, suhbat ertaga yana ochiladi.`,
        code: 'TALK_LIMIT',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
