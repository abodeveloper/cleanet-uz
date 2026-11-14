/**
 * `POST /ai/assistant/ask/stream` — savol, javob tayyorlanayotganda
 * BOSQICHLAR va javob MATNI bo'lak-bo'lak bilan. Faqat WEB: brauzerning
 * `fetch` oqimini o'qiydi (axios javob tanasini bo'lak-bo'lak bermaydi). Barrel'dan eksport QILINMAYDI —
 * mobil `aiAssistantApi.ask` ni ishlatadi.
 */
import { useAuthStore } from '@/stores/auth-store';
import type { AskAssistantPayload, AskAssistantResponse } from './api';
import type { AssistantStage } from './ask-stages';

const baseURL = import.meta.env.VITE_API_URL ?? '/api';

/** Oddiy `ask` bilan bir xil chegara — cheksiz kutish spinnerda qotmasin. */
const ASK_TIMEOUT_MS = 90_000;

type StreamEvent =
  | ({ type: 'stage' } & AssistantStage)
  | { type: 'delta'; text: string }
  | { type: 'reset' }
  | { type: 'result'; data: AskAssistantResponse }
  | {
      type: 'error';
      status: number;
      message: string | string[];
      code?: string;
    };

/** Xato chat oynasi o'qiydigan shaklda (`response.data.message`). */
export class AskStreamError extends Error {
  response: { status: number; data: { message: string | string[]; code?: string } };

  constructor(status: number, message: string | string[], code?: string) {
    super(Array.isArray(message) ? message.join(', ') : message);
    this.response = { status, data: { message, code } };
  }
}

/** `data: {...}` qatorlarini ajratadi; to'liq kelmagan qism keyingi bo'lakka qoladi. */
export function splitEvents(buffer: string): {
  events: StreamEvent[];
  rest: string;
} {
  const parts = buffer.split('\n\n');
  const rest = parts.pop() ?? '';
  const events: StreamEvent[] = [];
  for (const part of parts) {
    const line = part
      .split('\n')
      .find((l) => l.startsWith('data:'));
    if (!line) continue;
    try {
      events.push(JSON.parse(line.slice(5).trim()) as StreamEvent);
    } catch {
      // Buzilgan qator — o'tkazib yuboriladi, oxirgi `result` hal qiladi.
    }
  }
  return { events, rest };
}

export type AskStreamHandlers = {
  /** Server o'tgan bosqich (tushunish, ma'lumot, javob yozish …). */
  onStage: (stage: AssistantStage) => void;
  /** Javob matnining yangi bo'lagi. */
  onText: (delta: string) => void;
  /** Yozilgan bo'laklar bekor — model qaytadan yozyapti. */
  onReset: () => void;
};

export async function askAssistantStream(
  payload: AskAssistantPayload,
  handlers: AskStreamHandlers,
): Promise<AskAssistantResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
  const token = useAuthStore.getState().token;

  try {
    let res: Response;
    try {
      res = await fetch(`${baseURL}/ai/assistant/ask/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch {
      throw new AskStreamError(
        0,
        controller.signal.aborted
          ? 'AI javobi juda uzoq kechikdi. Qayta urinib ko‘ring.'
          : "Server bilan bog'lanib bo'lmadi.",
      );
    }

    // Oqim boshlanmagan xato (huquq, sessiya, cheklov) — oddiy JSON javob.
    if (!res.ok || !res.body) {
      if (res.status === 401 && token) useAuthStore.getState().logout();
      const body = (await res.json().catch(() => null)) as {
        message?: string | string[];
        code?: string;
      } | null;
      throw new AskStreamError(
        res.status,
        body?.message ?? `So‘rov bajarilmadi (${res.status}).`,
        body?.code,
      );
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch {
        throw new AskStreamError(
          0,
          controller.signal.aborted
            ? 'AI javobi juda uzoq kechikdi. Qayta urinib ko‘ring.'
            : 'Aloqa uzildi. Qayta urinib ko‘ring.',
        );
      }
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      const { events, rest } = splitEvents(buffer);
      buffer = rest;
      for (const ev of events) {
        if (ev.type === 'stage') {
          const { type: _type, ...stage } = ev;
          handlers.onStage(stage as AssistantStage);
        } else if (ev.type === 'delta') {
          handlers.onText(ev.text);
        } else if (ev.type === 'reset') {
          handlers.onReset();
        } else if (ev.type === 'result') {
          return ev.data;
        } else if (ev.type === 'error') {
          throw new AskStreamError(ev.status, ev.message, ev.code);
        }
      }
    }
    throw new AskStreamError(0, 'Aloqa uzildi. Qayta urinib ko‘ring.');
  } finally {
    window.clearTimeout(timer);
  }
}
