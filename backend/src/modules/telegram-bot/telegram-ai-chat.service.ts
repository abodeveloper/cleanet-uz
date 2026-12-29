import { ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantContext } from '../../common/context/tenant.context';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { SubscriptionAccessMode } from '../../common/enums';
import type { User } from '../../entities/user.entity';
import { AssistantActionService } from '../ai-assistant/actions/assistant-action.service';
import {
  describeProposalUz,
  describeResultUz,
  proposalTextUz,
  type AssistantActionProposal,
} from '../ai-assistant/actions/assistant-actions';
import { AiAssistantService } from '../ai-assistant/ai-assistant.service';
import {
  AskAssistantDto,
  type AssistantTurnDto,
} from '../ai-assistant/dto/ask-assistant.dto';
import { TelegramApiService } from './telegram-api.service';
import type { CardResult } from '../ai-assistant/actions/card-result';
import { TelegramSessionService } from './telegram-session.service';

export const AI_CHAT_SESSION = 'ai_action_pending';
const EXPIRED = 'Taklif eskirgan — savolni qayta yuboring.';
/** Oxirgi 3 savol-javob — «Kimga?» → «901234567» davomi shundan tushuniladi. */
const HISTORY_TURNS = 12;

type PendingAction = { token: string } | null;
type ChatPayload = {
  /** Shu xabar tugmalarining belgisi — eski xabar tugmasi yangi amalni bosmasin. */
  nonce?: string;
  actions?: PendingAction[];
  history?: AssistantTurnDto[];
};

/**
 * Tugma natijasi suhbat xotirasiga: «yaratildimi?» desa AI «hali
 * tasdiqlanmagan» demasin (2026-12-25). Tugmalar faqat oxirgi javobniki (`nonce`).
 */
function withCards(
  history: AssistantTurnDto[] | undefined,
  next: (c: CardResult, index: number) => CardResult,
): AssistantTurnDto[] | undefined {
  return history?.map((t, n) =>
    n === history.length - 1 && t.cards
      ? { ...t, cards: t.cards.map(next) }
      : t,
  );
}

/**
 * Xodim botidagi AI suhbati: savol, ovoz, amalni tasdiqlash. Har chaqiruv
 * korxona kontekstida (`TenantContext`) — HTTP'da uni interceptor qo'yadi,
 * bu yerda esa yo'q edi va deyarli hamma amal «Korxona konteksti topilmadi»
 * bilan yiqilardi (2026-12-22). Obuna qulfi ham shu yerda: guard faqat HTTP'da.
 */
@Injectable()
export class TelegramAiChatService {
  constructor(
    private readonly api: TelegramApiService,
    private readonly sessions: TelegramSessionService,
    private readonly assistant: AiAssistantService,
    private readonly actions: AssistantActionService,
    private readonly access: CompanyAccessService,
  ) {}

  async chat(chatId: string, text: string, staff: User): Promise<void> {
    const session = await this.sessions.get(chatId);
    const own = session?.state === AI_CHAT_SESSION;
    const payload = (own ? (session.payload ?? {}) : {}) as ChatPayload;
    const dto = new AskAssistantDto();
    dto.message = text.slice(0, 1000);
    dto.locale = 'uz';
    dto.history = payload.history ?? [];
    let answer: string;
    let proposals: AssistantActionProposal[];
    try {
      const result = await this.inCompany(staff, (user) =>
        this.assistant.ask(dto, user),
      );
      answer = result.answer ?? '';
      // Keshdan kelgan javobda `actions` yo'q — tip union.
      proposals =
        (result as { actions?: AssistantActionProposal[] }).actions ?? [];
    } catch (err) {
      await this.say(chatId, `⚠️ ${errorText(err, 'AI javob bera olmadi.')}`);
      return;
    }
    const nonce = randomBytes(4).toString('hex');
    await this.sessions.set(chatId, AI_CHAT_SESSION, {
      nonce,
      actions: proposals.map((p) => ({ token: p.token })),
      history: [
        ...dto.history,
        { role: 'user' as const, text: dto.message },
        ...(answer
          ? [
              {
                role: 'assistant' as const,
                text: answer.slice(0, 600),
                ...(proposals.length
                  ? {
                      cards: proposals.slice(0, 5).map((a) => ({
                        state: 'pending' as const,
                        type: a.type,
                        text: describeProposalUz(a).slice(0, 300),
                      })),
                    }
                  : {}),
              },
            ]
          : []),
      ].slice(-HISTORY_TURNS),
    });
    if (proposals.length === 0) {
      await this.say(chatId, answer || 'AI javob bera olmadi.');
      return;
    }
    // Amalning TO'LIQ matni xabarda: tugma 40 belgida kesilardi va xodim
    // summani ko'rmasdan bosardi.
    const list = proposals.map((p, i) =>
      proposals.length > 1
        ? `${i + 1}. ${proposalTextUz(p)}`
        : proposalTextUz(p),
    );
    await this.say(chatId, `${list.join('\n\n')}\n\n${answer}`, {
      inline_keyboard: [
        ...proposals.map((_, i) => [
          {
            text:
              proposals.length > 1 ? `✅ ${i + 1}. Bajarish` : '✅ Bajarish',
            callback_data: `aiact:c:${nonce}:${i}`,
          },
        ]),
        [{ text: '❌ Bekor qilish', callback_data: `aiact:x:${nonce}` }],
      ],
    });
  }

  async voice(
    chatId: string,
    file: Express.Multer.File,
    staff: User,
  ): Promise<void> {
    let text: string | undefined;
    try {
      const r = await this.inCompany(staff, (user) =>
        this.assistant.transcribe(file, 'uz', user),
      );
      text = r.text;
    } catch (err) {
      await this.say(
        chatId,
        `⚠️ ${errorText(err, 'Ovozni qayta ishlashda xato.')}`,
      );
      return;
    }
    if (!text) {
      await this.say(chatId, '⚠️ Ovoz matnga aylantirilmadi.');
      return;
    }
    // Nima eshitilgani ko'rinsin: summa noto'g'ri tanilsa xodim payqaydi.
    await this.say(chatId, `🎤 «${text.slice(0, 1000)}»`);
    await this.chat(chatId, text, staff);
  }

  /** `aiact:c:<nonce>:<i>` — bajarish, `aiact:x:<nonce>` — bekor. */
  async callback(chatId: string, data: string, staff: User): Promise<void> {
    const [, op, nonce, index] = data.split(':');
    const session = await this.sessions.get(chatId);
    const payload = (
      session?.state === AI_CHAT_SESSION ? (session.payload ?? {}) : {}
    ) as ChatPayload;
    if (!nonce || payload.nonce !== nonce) {
      await this.say(chatId, EXPIRED);
      return;
    }
    if (op === 'x') {
      await this.sessions.set(chatId, AI_CHAT_SESSION, {
        history: withCards(payload.history, (c) =>
          c.state === 'pending' ? { state: 'cancelled' } : c,
        ),
      });
      await this.say(chatId, 'Bekor qilindi — hech narsa yozilmadi.');
      return;
    }
    const i = Number(index);
    const action = payload.actions?.[i];
    if (!action) {
      await this.say(chatId, EXPIRED);
      return;
    }
    let done: string;
    try {
      const r = await this.inCompany(staff, (user) =>
        this.actions.confirm(action.token, user),
      );
      done = describeResultUz(r);
    } catch (err) {
      // Amal o'tmadi — tugma qoladi, sababi tuzatilgach qayta bosiladi.
      await this.say(
        chatId,
        `⚠️ ${errorText(err, 'Amalni bajarib bo‘lmadi.')}`,
      );
      return;
    }
    await this.sessions.set(chatId, AI_CHAT_SESSION, {
      ...payload,
      actions: payload.actions?.map((a, k) => (k === i ? null : a)),
      history: withCards(payload.history, (c, k) =>
        k === i ? { state: 'done', text: done.slice(0, 300) } : c,
      ),
    });
    await this.say(chatId, `✅ ${done}`);
  }

  private async inCompany<T>(
    staff: User,
    fn: (user: AuthUser) => Promise<T>,
  ): Promise<T> {
    const companyId = staff.companyId;
    if (companyId) {
      const { mode } = await this.access.getSnapshot(companyId);
      if (mode !== SubscriptionAccessMode.FULL) {
        throw new ForbiddenException(
          'Korxona obunasi tugagan — AI yordamchi va amallar vaqtincha yopiq',
        );
      }
    }
    return TenantContext.run(
      { companyId, userId: staff.id, role: staff.role },
      () =>
        fn({
          userId: staff.id,
          sub: staff.id,
          companyId,
          role: staff.role,
          fullName: staff.fullName,
        }),
    );
  }

  /** Oddiy matn: mijoz ismi yoki izohdagi «<» HTML rejimida xabarni yo'q qilardi. */
  private say(
    chatId: string,
    text: string,
    replyMarkup?: Record<string, unknown>,
  ) {
    return this.api.sendMessage(chatId, text.slice(0, 3500), {
      parseMode: null,
      ...(replyMarkup ? { replyMarkup } : {}),
    });
  }
}

function errorText(err: unknown, fallback: string): string {
  if (err instanceof HttpException) {
    const res = err.getResponse();
    const msg =
      typeof res === 'string'
        ? res
        : (res as { message?: string | string[] }).message;
    if (msg) return Array.isArray(msg) ? msg.join(', ') : msg;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}
