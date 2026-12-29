/**
 * Google Live hodisalarini suhbat holatiga aylantirish. Sof — tarmoq ham,
 * React ham yo'q. Faqat web (barrel'da emas).
 */
import { writeTsex } from './spoken-uzbek';

export type TalkPhase = 'listening' | 'thinking' | 'speaking';

export type TalkUsage = {
  textIn: number;
  audioIn: number;
  textOut: number;
  audioOut: number;
};

export type TalkEffect =
  /** Model yordamchidan so'rayapti — har chaqiruvga AYNAN bitta javob kerak. */
  | { type: 'call'; callId: string; name: string; question: string }
  /** Yordamchisiz o'tgan savol-javob («Qaysi buyurtma?») — tarixga yoziladi. */
  | { type: 'exchange'; user: string; reply: string }
  | { type: 'usage'; usage: TalkUsage }
  | { type: 'reconnect' }
  | { type: 'ended' }
  | { type: 'error'; code: string; message: string };

export type TalkEvent = { event_type?: string } & Record<string, unknown>;

type Turn = { user: string; reply: string; called: boolean };
export type TalkMachine = {
  phase: TalkPhase;
  /** Hozir aytilayotgan (yoki oxirgi) gap — suzuvchi panelda ko'rinadi. */
  spoken: string;
  turn: Turn;
  /** Javobi hali qaytmagan chaqiruvlar. */
  waiting: number;
  sources: Record<string, 'user' | 'model'>;
};

const emptyTurn = (): Turn => ({ user: '', reply: '', called: false });

export const newTalkMachine = (): TalkMachine => ({
  phase: 'listening',
  spoken: '',
  turn: emptyTurn(),
  waiting: 0,
  sources: {},
});

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? Math.floor(x) : 0;
};

/** Google sarfi: suhbat boshidan beri JAMI, matn va ovoz alohida. */
export function readUsage(raw: unknown): TalkUsage | null {
  if (!raw || typeof raw !== 'object') return null;
  const u = raw as Record<string, unknown>;
  const of = (list: unknown, modality: string) =>
    Array.isArray(list)
      ? list
          .filter((x) => (x as { modality?: string })?.modality === modality)
          .reduce((s: number, x) => s + num((x as { tokens?: unknown }).tokens), 0)
      : 0;
  return {
    textIn: of(u.input_tokens_by_modality, 'text'),
    audioIn: of(u.input_tokens_by_modality, 'audio'),
    // O'ylash tokenlari matn chiqish narxida.
    textOut: of(u.output_tokens_by_modality, 'text') + num(u.total_thought_tokens),
    audioOut: of(u.output_tokens_by_modality, 'audio'),
  };
}

/** Suhbat ekranidagi oxirgi, hali yozuvga tushmagan gaplar. */
export type TalkLine = {
  /** Odam gapiryapti, matni hali kelmagan (Google uni gap tugagach beradi). */
  hearing: boolean;
  user: string;
  reply: string;
};

/**
 * Yordamchi so'ralgan navbat yozuvda allaqachon bor: savol darhol, javob
 * tayyor bo'lgach qo'shiladi. Bu yerda faqat unda YO'Q gaplar.
 */
export function pendingLine(m: TalkMachine): TalkLine {
  const { user, reply, called } = m.turn;
  return {
    hearing: !user && !called && Object.values(m.sources).includes('user'),
    user: called ? '' : writeTsex(user.trim()),
    reply: called ? '' : writeTsex(reply.trim()),
  };
}

const resting = (m: TalkMachine): TalkPhase =>
  m.waiting > 0 ? 'thinking' : 'listening';

/** Yordamchisiz o'tgan juftlik; yordamchi so'ralgan navbatda — yo'q. */
export function pendingExchange(m: TalkMachine): TalkEffect[] {
  const user = writeTsex(m.turn.user.trim());
  const reply = writeTsex(m.turn.reply.trim());
  return !m.turn.called && user && reply
    ? [{ type: 'exchange', user, reply }]
    : [];
}

export function reduceTalk(
  m: TalkMachine,
  e: TalkEvent,
): { next: TalkMachine; effects: TalkEffect[] } {
  const same = (effects: TalkEffect[] = []) => ({ next: m, effects });
  const usage = readUsage(e.usage);
  const extra: TalkEffect[] = usage ? [{ type: 'usage', usage }] : [];

  switch (e.event_type) {
    case 'output.transcript.start': {
      const id = str(e.transcript_id);
      const source = e.source === 'user' ? 'user' : 'model';
      const sources = { ...m.sources, [id]: source } as TalkMachine['sources'];
      if (source === 'model') {
        return { next: { ...m, sources, spoken: '' }, effects: [] };
      }
      // Odam yangi gap boshladi — oldingi navbat yakunlandi.
      return {
        next: { ...m, sources, turn: emptyTurn(), phase: resting(m) },
        effects: pendingExchange(m),
      };
    }
    case 'output.transcript.delta': {
      // Oraliq matn keyin o'zgaradi — faqat yakuniysi olinadi.
      if (e.transcription_type === 'interim') return same();
      const text = str(e.text);
      const source = m.sources[str(e.transcript_id)];
      if (!text || !source) return same();
      const turn =
        source === 'user'
          ? { ...m.turn, user: m.turn.user + text }
          : { ...m.turn, reply: m.turn.reply + text };
      return {
        next: {
          ...m,
          turn,
          spoken: source === 'model' ? m.spoken + text : m.spoken,
        },
        effects: [],
      };
    }
    case 'output.transcript.stop': {
      const { [str(e.transcript_id)]: _done, ...sources } = m.sources;
      return { next: { ...m, sources }, effects: [] };
    }
    // Zaxira zanjir: gap matnga aylanyapti.
    case 'steps.busy':
      return { next: { ...m, phase: 'thinking' }, effects: [] };
    case 'output.audio.start':
      return { next: { ...m, phase: 'speaking' }, effects: [] };
    case 'output.audio.stop':
    case 'output.interrupted':
      return { next: { ...m, phase: resting(m) }, effects: [] };
    case 'function_call': {
      const args = e.arguments as { question?: unknown } | undefined;
      return {
        next: {
          ...m,
          waiting: m.waiting + 1,
          phase: m.phase === 'speaking' ? 'speaking' : 'thinking',
          turn: { ...m.turn, called: true },
        },
        effects: [
          {
            type: 'call',
            callId: str(e.call_id),
            name: str(e.name),
            question: writeTsex(str(args?.question).trim() || m.turn.user.trim()),
          },
        ],
      };
    }
    case 'interaction.requires_reconnection':
      return same([{ type: 'reconnect' }]);
    case 'interaction.completed':
    case 'interaction.cancelled':
      return same([...extra, { type: 'ended' }]);
    case 'error': {
      const err = e.error as { code?: unknown; message?: unknown } | undefined;
      return same([
        { type: 'error', code: str(err?.code), message: str(err?.message) },
      ]);
    }
    default:
      return same(extra);
  }
}

/** Chaqiruv javobi yuborildi. */
export function answered(m: TalkMachine): TalkMachine {
  const waiting = Math.max(0, m.waiting - 1);
  return {
    ...m,
    waiting,
    phase: m.phase === 'speaking' ? 'speaking' : waiting ? 'thinking' : 'listening',
  };
}

/** Modelga beriladigan matn: belgilarsiz va qisqa (to'lig'i ekranda). */
export function spokenAnswer(text: string): string {
  return text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/^\s*#+\s*/gm, '')
    // Jadval ekranda: ustun chiziqlarini model ovozda o'qib yuborardi.
    .replace(/(?:^[ \t]*\|.*(?:\n|$))+/gm, '(the table is on the screen)\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 2500);
}
