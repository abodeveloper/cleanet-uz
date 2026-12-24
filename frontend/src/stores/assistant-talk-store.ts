import { create } from 'zustand';
import { talkApi } from '@/modules/ai-assistant/talk/talk-api';
import { TalkConnection } from '@/modules/ai-assistant/talk/talk-connection';
import {
  answered,
  newTalkMachine,
  pendingExchange,
  reduceTalk,
  spokenAnswer,
  type TalkEffect,
  type TalkMachine,
  type TalkPhase,
  type TalkUsage,
} from '@/modules/ai-assistant/talk/talk-events';
import type { AssistantTurn } from '@/modules/ai-assistant/api';
import { useAuthStore } from './auth-store';

/** Nega tugadi — ekranda aytiladi (`user` — odam o'zi, aytilmaydi). */
export type TalkEnd = 'user' | 'limit' | 'idle' | 'lost' | 'elsewhere' | 'mic';
export type TalkStartError = 'micDenied' | 'failed' | { message: string };

/** Yordamchining javobi: ekranga to'lig'i chiqqan, modelga qisqasi ketadi. */
export type TalkAnswer =
  | { ok: true; text: string; card: boolean; visual: boolean }
  | { ok: false; error: string };
type AskBridge = {
  ask: (question: string) => Promise<TalkAnswer>;
  /** Yordamchisiz o'tgan savol-javobni tarixga yozish. */
  note: (user: string, reply: string) => void;
};

type TalkState = {
  status: 'off' | 'connecting' | 'on';
  phase: TalkPhase;
  muted: boolean;
  startedAt: number;
  /** Suhbat shu paytda (ms) tugaydi — server aytgan qoldiqdan. */
  endsAt: number;
  spoken: string;
  heard: string;
  /** Ekran: shar yoki yozma chat (pastida ovoz paneli). */
  view: 'stage' | 'chat';
  setView: (view: 'stage' | 'chat') => void;
  /** Suhbat boshlanganda chatdagi oxirgi xabar — undan keyingisi shu suhbatniki. */
  sinceId: string | null;
  /** Oxirgi javobda ekranda grafik yoki tasdiq kartasi bor. */
  attachment: 'visual' | 'card' | null;
  ended: { why: TalkEnd; at: number } | null;
  start: (input: {
    locale: string;
    voice?: string;
    history: AssistantTurn[];
    sinceId: string | null;
  }) => Promise<TalkStartError | null>;
  stop: (why?: TalkEnd) => void;
  toggleMute: () => void;
};

/** Hech kim gapirmasa — ochiq qolgan mikrofon pul va maxfiylik xavfi. */
const IDLE_MS = 3 * 60_000;
const RECONNECT_TRIES = 2;
/** Server aytgan sabab → ekrandagi gap. */
const END_OF = {
  limit: 'limit',
  replaced: 'elsewhere',
  closed: 'lost',
} as const;

type Session = {
  id: string;
  interactionId: string;
  auth: string | null;
  link: TalkConnection;
  machine: TalkMachine;
  usage: TalkUsage | null;
  heardAt: number;
  timers: number[];
  reconnecting: boolean;
};

/**
 * Jonli ulanish React'dan TASHQARIDA: chat paneli yopilsa yoki boshqa sahifaga
 * o'tilsa ham suhbat uzilmasin (egasi tanlagan A + D, 2026-12-24).
 */
let session: Session | null = null;
/** Har boshlash/tugatishda oshadi — kechikkan javob eski suhbatga tegmaydi. */
let run = 0;
let bridge: AskBridge | null = null;

/** Chat oynasi (panel yoki sahifa) savolni qabul qiladi; oxirgisi ishlaydi. */
export function bindTalkChat(next: AskBridge): () => void {
  bridge = next;
  return () => {
    if (bridge === next) bridge = null;
  };
}

export const talkLevels = () => session?.link.levels() ?? { mic: 0, voice: 0 };

export const useAssistantTalkStore = create<TalkState>()((set, get) => {
  const later = () => new Promise((r) => window.setTimeout(r, 400));

  const askChat = async (question: string): Promise<TalkAnswer> => {
    // Panel ↔ sahifa almashayotganda chat bir lahza yo'q bo'ladi.
    for (let i = 0; i < 5 && !bridge; i += 1) await later();
    if (!bridge) return { ok: false, error: 'chat_closed' };
    return bridge.ask(question);
  };

  const apply = async (s: Session, effect: TalkEffect) => {
    if (effect.type === 'usage') s.usage = effect.usage;
    else if (effect.type === 'exchange') bridge?.note(effect.user, effect.reply);
    else if (effect.type === 'ended') get().stop('lost');
    else if (effect.type === 'reconnect') void reconnect(s);
    else if (effect.type === 'call') {
      // Har chaqiruvga AYNAN bitta javob — aks holda model kutib qoladi.
      const answer = await askChat(effect.question).catch(
        (): TalkAnswer => ({ ok: false, error: 'failed' }),
      );
      if (session !== s) return;
      s.link.send({
        event_type: 'function_result',
        call_id: effect.callId,
        name: effect.name,
        is_error: !answer.ok,
        result: answer.ok
          ? {
              answer: spokenAnswer(answer.text),
              confirmation_on_screen: answer.card,
              chart_on_screen: answer.visual,
            }
          : { error: answer.error },
      });
      s.heardAt = Date.now();
      s.machine = answered(s.machine);
      set({
        phase: s.machine.phase,
        attachment: answer.ok
          ? answer.card
            ? 'card'
            : answer.visual
              ? 'visual'
              : null
          : null,
      });
    }
  };

  const reconnect = async (s: Session) => {
    if (s.reconnecting || session !== s) return;
    s.reconnecting = true;
    set({ status: 'connecting' });
    for (let i = 0; i < RECONNECT_TRIES; i += 1) {
      try {
        const { token } = await talkApi.reconnect(s.id);
        if (session !== s) return;
        await s.link.open(s.interactionId, token);
        if (session !== s) return;
        s.reconnecting = false;
        set({ status: 'on' });
        return;
      } catch {
        if (session !== s) return;
        await later();
      }
    }
    get().stop('lost');
  };

  const beat = async (s: Session) => {
    try {
      const res = await talkApi.beat(s.id, s.usage);
      if (session !== s) return;
      if (res.ended) get().stop(END_OF[res.reason ?? 'closed']);
      else set({ endsAt: Date.now() + res.secondsLeft * 1000 });
    } catch {
      // Tarmoq uzilgan bo'lsa server o'zi yopadi, keyingi belgi buni aytadi.
    }
  };

  const watch = (s: Session, beatSeconds: number) => {
    s.timers.push(
      window.setInterval(() => void beat(s), beatSeconds * 1000),
      window.setInterval(() => {
        if (Date.now() >= get().endsAt) get().stop('limit');
        else if (s.machine.waiting === 0 && Date.now() - s.heardAt > IDLE_MS)
          get().stop('idle');
      }, 1000),
    );
  };

  return {
    status: 'off',
    phase: 'listening',
    muted: false,
    startedAt: 0,
    endsAt: 0,
    spoken: '',
    heard: '',
    view: 'stage',
    setView: (view) => set({ view }),
    sinceId: null,
    attachment: null,
    ended: null,

    start: async (input) => {
      if (get().status !== 'off') return null;
      const mine = ++run;
      set({
        status: 'connecting',
        phase: 'listening',
        muted: false,
        spoken: '',
        heard: '',
        view: 'stage',
        sinceId: input.sinceId,
        attachment: null,
        ended: null,
      });
      let mic: MediaStream | null = null;
      let link: TalkConnection | null = null;
      let ticketId: string | null = null;
      const auth = talkApi.token();
      /** Boshlanmay qolgan suhbat: mikrofon ham, serverdagi qator ham yopiladi. */
      const drop = () => {
        if (link) link.close();
        else mic?.getTracks().forEach((t) => t.stop());
        if (ticketId) void talkApi.end(ticketId, null, auth);
      };
      try {
        // Avval ruxsat: rad etilsa serverda bo'sh suhbat ochilmasin.
        try {
          mic = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch {
          if (mine === run) set({ status: 'off' });
          return 'micDenied';
        }
        if (mine !== run) {
          drop();
          return null;
        }
        const ticket = await talkApi.start({
          locale: input.locale,
          voice: input.voice,
          history: input.history,
        });
        ticketId = ticket.id;
        if (mine !== run) {
          drop();
          return null;
        }
        const s: Session = {
          id: ticket.id,
          interactionId: ticket.interactionId,
          auth,
          link: null as never,
          machine: newTalkMachine(),
          usage: null,
          heardAt: Date.now(),
          timers: [],
          reconnecting: false,
        };
        link = new TalkConnection(mic, {
          event: (e) => {
            if (session !== s) return;
            const { next, effects } = reduceTalk(s.machine, e);
            const moved = next !== s.machine;
            s.machine = next;
            if (moved) {
              s.heardAt = Date.now();
              set({
                phase: next.phase,
                spoken: next.spoken,
                heard: next.heard,
              });
            }
            for (const effect of effects) void apply(s, effect);
          },
          lost: () => void reconnect(s),
        });
        s.link = link;
        session = s;
        mic.getAudioTracks()[0]?.addEventListener('ended', () => {
          if (session === s) get().stop('mic');
        });
        await link.open(ticket.interactionId, ticket.token);
        if (mine !== run) return null; // `stop` allaqachon yopgan
        const now = Date.now();
        s.heardAt = now;
        set({
          status: 'on',
          startedAt: now,
          endsAt: now + ticket.secondsLeft * 1000,
        });
        watch(s, ticket.beatSeconds);
        return null;
      } catch (err) {
        if (mine !== run) return null;
        run += 1;
        session = null;
        drop();
        set({ status: 'off' });
        const message = err instanceof Error ? err.message : '';
        return message && message !== 'talk_connect_failed'
          ? { message }
          : 'failed';
      }
    },

    stop: (why = 'user') => {
      if (get().status === 'off') return;
      run += 1;
      const s = session;
      session = null;
      if (s) {
        for (const timer of s.timers) window.clearInterval(timer);
        for (const x of pendingExchange(s.machine))
          if (x.type === 'exchange') bridge?.note(x.user, x.reply);
        s.link.close();
        void talkApi.end(s.id, s.usage, talkApi.token() ?? s.auth);
      }
      set({ status: 'off', muted: false, ended: { why, at: Date.now() } });
    },

    toggleMute: () => {
      const muted = !get().muted;
      session?.link.mute(muted);
      set({ muted });
    },
  };
});

// Chiqib ketgan yoki sahifani yopgan odamning mikrofoni ochiq qolmasin.
useAuthStore.subscribe((s, prev) => {
  // Token YANGILANISHI chiqish emas — faqat odam almashsa yoki chiqsa.
  if (prev.token && (!s.token || s.user?.id !== prev.user?.id))
    useAssistantTalkStore.getState().stop();
});
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () =>
    useAssistantTalkStore.getState().stop(),
  );
}
