import { create } from 'zustand';
import { aiAssistantApi } from '@/modules/ai-assistant/api';
import { talkApi } from '@/modules/ai-assistant/talk/talk-api';
import { sayTsex, writeTsex } from '@/modules/ai-assistant/talk/spoken-uzbek';
import {
  TalkConnection,
  type TalkLink,
  type TalkListeners,
} from '@/modules/ai-assistant/talk/talk-connection';
import { StepTalk, type StepPhrases } from '@/modules/ai-assistant/talk/step-talk';
import {
  answered,
  newTalkMachine,
  pendingLine,
  pendingExchange,
  reduceTalk,
  spokenAnswer,
  type TalkEffect,
  type TalkLine,
  type TalkMachine,
  type TalkPhase,
  type TalkUsage,
} from '@/modules/ai-assistant/talk/talk-events';
import type { AssistantTurn } from '@/modules/ai-assistant/api';
import { useAuthStore } from './auth-store';

/** Nega tugadi — ekranda aytiladi (`user` — odam o'zi, aytilmaydi). */
export type TalkEnd = 'user' | 'limit' | 'idle' | 'lost' | 'elsewhere' | 'mic';
export type TalkStartError =
  | 'micDenied'
  | 'failed'
  | { message: string }
  /** Google chegarasi tugagan: qachon ochilishi (ISO). */
  | { busyUntil: string | null };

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
  /** Hali yozuvga tushmagan gaplar — suhbat ekranida oxirgi qator. */
  line: TalkLine;
  /** Ekran: shar yoki yozma chat (pastida ovoz paneli). */
  view: 'stage' | 'chat';
  setView: (view: 'stage' | 'chat') => void;
  /** Suhbat boshlanganda chatdagi oxirgi xabar — undan keyingisi shu suhbatniki. */
  sinceId: string | null;
  /** Brauzer ovozni to'sgan — ekranda «Ovozni yoqish» tugmasi. */
  soundBlocked: boolean;
  unblockSound: () => void;
  /** Oxirgi javobda ekranda grafik yoki tasdiq kartasi bor. */
  attachment: 'visual' | 'card' | null;
  ended: { why: TalkEnd; at: number } | null;
  /** `steps` — Google Live yopiq, zaxira zanjir ishlayapti. */
  engine: 'live' | 'steps';
  /** Javobni bo'lib, yana gapirish (zaxira zanjirda ovoz bilan bo'linmaydi). */
  interrupt: () => void;
  start: (input: {
    /** Jonli suhbat ochiqmi; `steps` — zaxira gaplari, sozlanmagan bo'lsa `null`. */
    live: boolean;
    steps: StepPhrases | null;
    locale: string;
    voice?: string;
    history: AssistantTurn[];
    sinceId: string | null;
  }) => Promise<TalkStartError | null>;
  stop: (why?: TalkEnd) => void;
  toggleMute: () => void;
};

const NO_LINE: TalkLine = { hearing: false, user: '', reply: '' };

/** Hech kim gapirmasa — ochiq qolgan mikrofon pul va maxfiylik xavfi. */
const IDLE_MS = 3 * 60_000;
/** Tarmoq almashishi bir necha soniya oladi: 2 marta 0,4 s — yetmasdi. */
/** Zaxira zanjirda vaqtni server o'lchamaydi (savol chegarasi ushlaydi). */
const STEPS_MAX_MS = 30 * 60_000;
/** Shu sabablarda zaxiraga o'tiladi; daqiqa yoki AI chegarasi tugaganda — yo'q. */
const FALL_BACK = ['TALK_BUSY', 'TALK_UNAVAILABLE', 'TALK_NOT_CONFIGURED'];
const SAY_MAX_MS = 20_000;
const RECONNECT_WAITS = [400, 1000, 2000, 4000, 8000];
/** Server aytgan sabab → ekrandagi gap. */
const END_OF = {
  limit: 'limit',
  replaced: 'elsewhere',
  closed: 'lost',
} as const;

/** Ichki sabab kodi ovozda o'qilmasin — model shu gapni aytadi. */
const SPOKEN_ERROR: Record<string, string> = {
  chat_closed: 'The answer could not be opened. Ask the person to try again.',
  failed: 'The data could not be loaded. Ask the person to try again.',
  empty_question: 'The question was not heard. Ask the person to repeat it.',
};
const codeOf = (err: unknown) =>
  (err as { apiCode?: string } | null)?.apiCode;

/**
 * Suhbat paytida ekran o'chmasin: telefon qulflansa sahifa to'xtab, suhbat
 * uzilardi. Qo'llamaydigan brauzerda — jim o'tiladi.
 */
const openMic = () =>
  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });

type Lock = { release: () => Promise<void> };
let awake: Lock | null = null;
async function keepAwake() {
  const api = (navigator as { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock;
  if (!api || document.visibilityState !== 'visible') return;
  const lock = await api.request('screen').catch(() => null);
  if (!lock) return;
  if (session && !awake) awake = lock;
  else void lock.release().catch(() => undefined);
}
function letSleep() {
  void awake?.release().catch(() => undefined);
  awake = null;
}

type Session = {
  /** Google suhbati; `null` — zaxira zanjir (serverda qator yo'q). */
  live: { id: string; interactionId: string; link: TalkConnection } | null;
  auth: string | null;
  link: TalkLink;
  machine: TalkMachine;
  usage: TalkUsage | null;
  heardAt: number;
  timers: number[];
  reconnecting: boolean;
  /** Oxirgi javobdan beri bosilgan kartalar natijasi — modelga keyingi javob bilan. */
  done: string[];
  saying: number;
  voice: { locale: string; voice?: string };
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

/**
 * Suhbat paytida karta bosildi — natijasi ovozda ham aytilsin. Zaxira zanjir
 * uni o'zi aytadi. Jonli Google'ga voqea yuborish shakli hujjatda yo'q,
 * shuning uchun gapni ILOVA o'qiydi (mikrofon o'chirib: model o'z suhbatdoshi
 * deb eshitmasin), modelga esa keyingi javob bilan fakt bo'lib boradi.
 */
export function tellTalk(text: string): void {
  const s = session;
  if (!s) return;
  if (!s.live) {
    s.link.tell?.(text);
    return;
  }
  s.done.push(text);
  // Odam yoki model gapiryapti — ustidan gapirilmaydi, matn ekranda bor.
  if (useAssistantTalkStore.getState().phase !== 'listening') return;
  s.saying += 1;
  const mine = s.saying;
  void sayAloud(text, s.voice, () => session === s && s.saying === mine, (on) => {
    if (session === s) s.link.mute(on || useAssistantTalkStore.getState().muted);
  });
}

async function sayAloud(
  text: string,
  voice: { locale: string; voice?: string },
  current: () => boolean,
  hold: (on: boolean) => void,
): Promise<void> {
  let url: string | null = null;
  try {
    const blob = await aiAssistantApi.speak(text, voice.locale, voice.voice);
    if (!current() || useAssistantTalkStore.getState().phase !== 'listening') return;
    url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    hold(true);
    const ended = new Promise<void>((done) => {
      audio.onended = audio.onerror = () => done();
      // Ovoz tugamay qotib qolsa ham mikrofon yopiq qolmasin.
      window.setTimeout(done, SAY_MAX_MS);
    });
    await audio.play();
    await ended;
    audio.pause();
  } catch {
    // Ovoz sozlanmagan yoki chegara tugagan — natija ekranda yozilgan.
  } finally {
    if (url) URL.revokeObjectURL(url);
    hold(false);
  }
}

export const talkLevels = () => session?.link.levels() ?? { mic: 0, voice: 0 };

export const useAssistantTalkStore = create<TalkState>()((set, get) => {
  const later = (ms = 400) => new Promise((r) => window.setTimeout(r, ms));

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
      const done = s.done.splice(0).map(sayTsex);
      s.link.send({
        event_type: 'function_result',
        call_id: effect.callId,
        name: effect.name,
        is_error: !answer.ok,
        result: answer.ok
          ? {
              answer: sayTsex(spokenAnswer(answer.text)),
              confirmation_on_screen: answer.card,
              chart_on_screen: answer.visual,
              ...(done.length ? { done_since_last_answer: done } : {}),
            }
          : { error: SPOKEN_ERROR[answer.error] ?? answer.error },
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
    const live = s.live;
    if (!live || s.reconnecting || session !== s) return;
    s.reconnecting = true;
    set({ status: 'connecting' });
    for (const wait of RECONNECT_WAITS) {
      try {
        const { token } = await talkApi.reconnect(live.id);
        if (session !== s) return;
        await live.link.open(live.interactionId, token);
        if (session !== s) return;
        s.reconnecting = false;
        set({ status: 'on' });
        return;
      } catch (err) {
        if (session !== s) return;
        // Server «suhbat tugagan» dedi — qayta urinish foydasiz.
        if (codeOf(err) === 'TALK_ENDED') break;
        await later(wait);
        if (session !== s) return;
      }
    }
    get().stop('lost');
  };

  const beat = async (s: Session) => {
    if (!s.live) return;
    try {
      const res = await talkApi.beat(s.live.id, s.usage);
      if (session !== s) return;
      if (res.ended) get().stop(END_OF[res.reason ?? 'closed']);
      else set({ endsAt: Date.now() + res.secondsLeft * 1000 });
    } catch {
      // Tarmoq uzilgan bo'lsa server o'zi yopadi, keyingi belgi buni aytadi.
    }
  };

  const listeners = (s: Session): TalkListeners => ({
    event: (e) => {
      if (session !== s) return;
      const { next, effects } = reduceTalk(s.machine, e);
      const moved = next !== s.machine;
      s.machine = next;
      if (moved) {
        s.heardAt = Date.now();
        set({ phase: next.phase, spoken: writeTsex(next.spoken), line: pendingLine(next) });
      }
      for (const effect of effects) void apply(s, effect);
    },
    lost: () => void reconnect(s),
    blocked: (soundBlocked) => {
      if (session === s) set({ soundBlocked });
    },
  });

  const newSession = (
    auth: string | null,
    voice: Session['voice'],
  ): Session => ({
    live: null,
    auth,
    link: null as never,
    machine: newTalkMachine(),
    usage: null,
    heardAt: Date.now(),
    timers: [],
    reconnecting: false,
    done: [],
    saying: 0,
    voice,
  });

  const begin = (s: Session, engine: 'live' | 'steps', ms: number, beatSeconds: number) => {
    const now = Date.now();
    s.heardAt = now;
    set({ status: 'on', engine, startedAt: now, endsAt: now + ms });
    watch(s, beatSeconds);
    void keepAwake();
  };

  /** Zaxira zanjir: shu ekran, shu tugmalar, faqat ovoz boshqa yo'ldan. */
  const startSteps = (
    mic: MediaStream,
    input: { locale: string; voice?: string; steps: StepPhrases | null },
    auth: string | null,
  ) => {
    const s = newSession(auth, { locale: input.locale, voice: input.voice });
    const link = new StepTalk(mic, listeners(s), {
      locale: input.locale,
      voice: input.voice,
      phrases: input.steps!,
    });
    s.link = link;
    session = s;
    mic.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (session === s) get().stop('mic');
    });
    begin(s, 'steps', STEPS_MAX_MS, 60);
    link.begin();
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
    engine: 'live',
    interrupt: () => {
      const link = session?.link;
      if (link instanceof StepTalk) link.interrupt();
    },
    muted: false,
    startedAt: 0,
    endsAt: 0,
    spoken: '',
    line: NO_LINE,
    view: 'stage',
    setView: (view) => set({ view }),
    sinceId: null,
    soundBlocked: false,
    unblockSound: () => session?.link.resume(),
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
        line: NO_LINE,
        view: 'stage',
        sinceId: input.sinceId,
        soundBlocked: false,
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
          mic = await openMic();
        } catch {
          if (mine === run) set({ status: 'off' });
          return 'micDenied';
        }
        if (mine !== run) {
          drop();
          return null;
        }
        if (!input.live) {
          startSteps(mic, input, auth);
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
        const s = newSession(auth, { locale: input.locale, voice: input.voice });
        link = new TalkConnection(mic, listeners(s));
        s.link = link;
        s.live = { id: ticket.id, interactionId: ticket.interactionId, link };
        session = s;
        mic.getAudioTracks()[0]?.addEventListener('ended', () => {
          if (session === s) get().stop('mic');
        });
        await link.open(ticket.interactionId, ticket.token);
        if (mine !== run) return null; // `stop` allaqachon yopgan
        begin(s, 'live', ticket.secondsLeft * 1000, ticket.beatSeconds);
        return null;
      } catch (err) {
        if (mine !== run) return null;
        session = null;
        const connect = err instanceof Error && err.message === 'talk_connect_failed';
        if (input.steps && (connect || FALL_BACK.includes(codeOf(err) ?? ''))) {
          drop();
          // `drop` mikrofonni yopdi — ruxsat bor, yangisi darhol ochiladi.
          const again = await openMic().catch(() => null);
          if (mine !== run) {
            again?.getTracks().forEach((t) => t.stop());
            return null;
          }
          if (again) {
            startSteps(again, input, auth);
            return null;
          }
        } else drop();
        run += 1;
        set({ status: 'off' });
        if (codeOf(err) === 'TALK_BUSY')
          return {
            busyUntil:
              (err as { body?: { busyUntil?: string } }).body?.busyUntil ?? null,
          };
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
        if (s.live) void talkApi.end(s.live.id, s.usage, talkApi.token() ?? s.auth);
      }
      letSleep();
      set({ status: 'off', muted: false, soundBlocked: false, ended: { why, at: Date.now() } });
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
  // Boshqa ilovaga o'tilganda brauzer qulfni o'zi oladi — qaytganda tiklanadi.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !session) return;
    letSleep();
    void keepAwake();
    session.link.resume();
  });
  window.addEventListener('pagehide', () =>
    useAssistantTalkStore.getState().stop(),
  );
}
