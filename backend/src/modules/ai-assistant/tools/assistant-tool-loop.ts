/**
 * Tool chaqiruvi LOOP'i — model o'zi tool chaqiradi, natijani ko'rib
 * keyingisini chaqiradi va oxirida javob yozadi. Sof: sessiya, executor va
 * vaqt tashqaridan beriladi (test soxta model bilan yuradi).
 *
 * Chegaralar:
 *   - `maxRounds` — tool chaqiriladigan qadamlar soni;
 *   - `maxCalls` — jami tool chaqiruvi (ortig'iga «chegara» javobi);
 *   - `deadline` — shundan keyin tool berilmaydi, model bor narsa bilan
 *     javob yozadi (`tools: false`);
 *   - `signal` — foydalanuvchi ketdi: keyingi qadam ochilmaydi.
 * Har model chaqiruviga — AYNAN bitta javob, o'sha tartibda (Gemini
 * tartib buzilsa 400 beradi).
 */
import type {
  LlmToolCall,
  LlmToolReply,
  LlmToolSession,
} from '../llm/llm-tools.types';
import type {
  AssistantToolCall,
  AssistantToolResult,
} from './assistant-tool.types';

export type ToolLoopOptions = {
  session: LlmToolSession;
  /** Model chaqiruvini tekshirib tool chaqiruviga aylantiradi (`null` — noma'lum). */
  toCall: (
    name: string,
    args: Record<string, unknown>,
  ) => AssistantToolCall | null;
  /** Har chaqiruvga bitta natija, o'sha tartibda. */
  execute: (calls: AssistantToolCall[]) => Promise<AssistantToolResult[]>;
  /** Natija modelga qaytadigan matn. */
  format: (result: AssistantToolResult) => string;
  /** Tool to'plami ishga tushdi (ekrandagi bosqich). */
  onBatch?: (calls: AssistantToolCall[], round: number) => void;
  /** Tool natijalari tayyor — model keyingi qadamga o'tadi. */
  onResults?: () => void;
  onText?: (delta: string) => void;
  /** Tool chaqirgan qadam matn chiqargan edi — ekrandagi bo'laklar bekor. */
  onReset?: () => void;
  maxRounds: number;
  maxCalls: number;
  deadline: number;
  now?: () => number;
  signal?: AbortSignal;
  /**
   * Amal tayyorlash (`prepare_action`) — ma'lumot tool'i emas: natijasi karta.
   * `stop` — javob shablon, model boshqa yozmaydi (kartani o'z so'zi bilan
   * qayta aytib «yozib qo'ydim» derdi).
   */
  action?: {
    name: string;
    run: (
      args: Record<string, unknown>,
    ) => Promise<{ content: string; ok: boolean; stop: boolean }>;
  };
  /** Birinchi qadamda tool majburiy — ma'lumot savoli (model raqam to'qimasin). */
  requireToolFirst?: boolean;
};

export type ToolLoopResult = {
  text: string;
  results: AssistantToolResult[];
  /** Tool chaqirilgan qadamlar soni. */
  rounds: number;
  model: string;
  /** Amal kartasi tayyor — `text` bo'sh, javob shablon bo'ladi. */
  stopped?: boolean;
};

/** Xodim o'zi to'xtatgan savol — jurnalda shu matn bilan yotadi. */
export const ASK_CANCELLED_TEXT = 'So‘rov bekor qilindi';

export class ToolLoopAbortedError extends Error {
  constructor() {
    super(ASK_CANCELLED_TEXT);
  }
}

export async function runToolLoop(
  opts: ToolLoopOptions,
): Promise<ToolLoopResult> {
  const now = opts.now ?? Date.now;
  const results: AssistantToolResult[] = [];
  let replies: LlmToolReply[] | null = null;
  let calls = 0;

  for (let round = 0; ; round += 1) {
    if (opts.signal?.aborted) throw new ToolLoopAbortedError();
    const allowTools =
      round < opts.maxRounds && calls < opts.maxCalls && now() < opts.deadline;

    let emitted = false;
    const turn = await opts.session.step(replies, {
      tools: allowTools,
      requireTool: allowTools && round === 0 && !!opts.requireToolFirst,
      onText: (delta) => {
        emitted = true;
        opts.onText?.(delta);
      },
    });

    if (turn.calls.length === 0 || !allowTools) {
      // Tool taqiqlangan qadamda chaqiruv qaytsa — matn bo'lsa o'sha javob.
      const text = turn.text.trim();
      if (!text) throw new Error('Model javob matnini qaytarmadi');
      return { text, results, rounds: round, model: turn.model };
    }

    // Tool chaqirgan qadamning matni — javob emas, kirish so'zi.
    if (emitted) opts.onReset?.();

    let stop = false;
    const prepared = new Map<number, LlmToolReply>();
    for (const [index, raw] of turn.calls.entries()) {
      if (raw.name !== opts.action?.name || calls >= opts.maxCalls) continue;
      calls += 1;
      // Ketma-ket: ikkita karta bir vaqtda bitta ro'yxatga yozilmasin.
      const r = await opts.action.run(raw.args);
      stop ||= r.stop;
      prepared.set(index, {
        id: raw.id,
        name: raw.name,
        content: r.content,
        ...(r.ok ? {} : { isError: true }),
      });
    }
    if (stop) {
      return {
        text: '',
        results,
        rounds: round + 1,
        model: turn.model,
        stopped: true,
      };
    }

    const runnable: Array<{ index: number; call: AssistantToolCall }> = [];
    const out: Array<LlmToolReply | null> = turn.calls.map(
      (raw: LlmToolCall, index) => {
        const done = prepared.get(index);
        if (done) return done;
        if (calls >= opts.maxCalls) {
          return {
            id: raw.id,
            name: raw.name,
            content:
              'Chaqirilmadi: tool chegarasi tugadi. Olingan ma’lumot bilan javob bering.',
            isError: true,
          };
        }
        const call = opts.toCall(raw.name, raw.args);
        if (!call) {
          return {
            id: raw.id,
            name: raw.name,
            content: `«${raw.name}» degan tool yo‘q. Faqat berilgan tool’lardan foydalaning.`,
            isError: true,
          };
        }
        calls += 1;
        runnable.push({ index, call });
        return null;
      },
    );

    if (runnable.length) {
      opts.onBatch?.(
        runnable.map((r) => r.call),
        round,
      );
      const executed = await opts.execute(runnable.map((r) => r.call));
      runnable.forEach((r, i) => {
        const result = executed[i];
        const raw = turn.calls[r.index];
        results.push(result);
        out[r.index] = {
          id: raw.id,
          name: raw.name,
          content: opts.format(result),
          ...(result.ok ? {} : { isError: true }),
        };
      });
    }
    opts.onResults?.();
    replies = out.filter((r): r is LlmToolReply => r !== null);
  }
}
