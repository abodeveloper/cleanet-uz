/**
 * Dvigatelni masofadan bloklash / yoqish — sof qoidalar (Nest'siz, test qilinadi).
 *
 * Tracker (SinoTrack ST-901 va boshqalar) relesi orqali yoqilg'i nasosini
 * uzadi. Bu XAVFLI amal: yo'lda ketayotgan mashina to'xtab qolishi mumkin.
 * Shuning uchun qaror serverda, faktlar bo'yicha:
 * - mashina TURGAN bo'lishi kerak (oxirgi nuqta yangi va tezlik ~0);
 * - sekin yurayotgan bo'lsa (≤ 20 km/soat) — faqat ATAYLAB tasdiq bilan
 *   (o'g'irlik: mashina svetoforda sekinlaganda bloklash);
 * - tez yurayotganda — rad etiladi: tracker o'zi ham 20 km/soatdan tez
 *   yurganda bajarmaydi, buyruq esa «yuborildi» bo'lib yolg'on turardi;
 * - sabab MAJBURIY, har urinish jurnalga (kim, qachon, nega).
 * Yoqish (`resume`) xavfsiz — mashinani ishga qaytaradi, sabab ixtiyoriy.
 */
import { normalizeTrackerId } from './vehicle-tracking-rules';

export const ENGINE_ACTIONS = ['stop', 'resume'] as const;
export type EngineAction = (typeof ENGINE_ACTIONS)[number];

/** `gprs` — Traccar orqali; `sms` — xodim o'zi SMS yubordi va shuni qayd etdi. */
export const ENGINE_CHANNELS = ['gprs', 'sms'] as const;
export type EngineChannel = (typeof ENGINE_CHANNELS)[number];

/**
 * `sent` — trackerga yetkazildi, javobi kutilmoqda; `confirmed` — tracker
 * javob berdi; `manual` — SMS bilan yuborilgan (tizim tekshira olmaydi);
 * `failed` — yuborib bo'lmadi (holatga ta'sir qilmaydi, faqat iz).
 */
export type EngineCommandStatus = 'sent' | 'confirmed' | 'manual' | 'failed';

/** Tracker javobini shuncha kutamiz — keyin «javob bermadi», SMS taklif qilinadi. */
export const ENGINE_REPLY_WAIT_MS = 3 * 60_000;
/**
 * Oxirgi nuqta shundan eski bo'lsa mashina turganini bilmaymiz. Dvigatel
 * o'chiq mashina har 180 soniyada yuboradi (tracker standarti), shuning
 * uchun 5 daqiqa.
 */
export const ENGINE_FIX_MAX_AGE_MS = 5 * 60_000;
/** Trackerdan shu vaqt ichida xabar bo'lmasa — ulanmagan deb hisoblanadi. */
export const ENGINE_LINK_MAX_AGE_MS = 5 * 60_000;
/** Shundan sekin — turibdi (GPS tebranishi 2–3 km/soat beradi). */
export const ENGINE_STOPPED_KMH = 5;
/** Shundan tez — tracker bajarmaydi (ST-901 qo'llanmasi), buyruq rad etiladi. */
export const ENGINE_DEVICE_MAX_KMH = 20;
/** Sabab kamida shuncha belgi — «.» bilan o'tib ketilmasin. */
export const ENGINE_REASON_MIN = 3;

export type EngineBlockReason =
  | 'noTracker'
  | 'offline'
  | 'noFix'
  | 'tooFast'
  | 'movingConfirm'
  | 'alreadyBlocked'
  | 'reasonRequired';

export interface EngineCheckInput {
  action: EngineAction;
  channel: EngineChannel;
  reason: string | null;
  /** Sekin yurayotgan mashinani bloklashga ATAYLAB rozilik. */
  confirmMoving: boolean;
  tracker: { lastMessageAt: Date | null; offlineSince: Date | null } | null;
  last: { speed: number | null; recordedAt: Date } | null;
  state: EngineState;
  now: Date;
}

const kmh = (ms: number | null) => (ms ?? 0) * 3.6;

/** Tracker hozir serverga ulanganmi (GPRS buyrug'i yetadimi). */
export function trackerLinked(
  tracker: { lastMessageAt: Date | null; offlineSince: Date | null } | null,
  now: Date,
): boolean {
  if (!tracker || tracker.offlineSince || !tracker.lastMessageAt) return false;
  return (
    now.getTime() - tracker.lastMessageAt.getTime() <= ENGINE_LINK_MAX_AGE_MS
  );
}

/**
 * Buyruqni yuborish mumkinmi. `null` — mumkin, aks holda SABAB kodi
 * (ekranda aynan shu aytiladi). SMS yo'lida ulanish va joy tekshirilmaydi:
 * SMS internetsiz ham yetadi, tezlik qoidasini tracker o'zi qo'llaydi —
 * lekin bloklashda sabab baribir majburiy.
 */
export function engineCommandBlock(
  input: EngineCheckInput,
): EngineBlockReason | null {
  const { action, channel, tracker, last, now } = input;
  if (!tracker) return 'noTracker';
  if (action === 'stop') {
    if ((input.reason ?? '').trim().length < ENGINE_REASON_MIN)
      return 'reasonRequired';
    // Qayta bloklash faqat javob kelmagan buyruqni takrorlash uchun.
    // Yoqish esa HAR DOIM mumkin — xato bloklashni darhol bekor qilish yo'li.
    if (input.state !== 'normal' && input.state !== 'stopNoReply')
      return 'alreadyBlocked';
  }
  if (channel === 'sms') return null;
  if (!trackerLinked(tracker, now)) return 'offline';
  if (action === 'resume') return null;
  if (
    !last ||
    now.getTime() - last.recordedAt.getTime() > ENGINE_FIX_MAX_AGE_MS
  )
    return 'noFix';
  const speed = kmh(last.speed);
  if (speed > ENGINE_DEVICE_MAX_KMH) return 'tooFast';
  if (speed >= ENGINE_STOPPED_KMH && !input.confirmMoving)
    return 'movingConfirm';
  return null;
}

/**
 * Mashina dvigatelining HOZIRGI holati — oxirgi (yiqilmagan) buyruqdan:
 * - `normal` — buyruq yo'q yoki oxirgisi yoqish (tasdiqlangan / SMS);
 * - `stopPending` / `resumePending` — yuborildi, tracker javobi kutilmoqda;
 * - `stopNoReply` / `resumeNoReply` — javob kelmadi (SMS taklif qilinadi);
 * - `blocked` — tracker tasdiqladi; `blockedSms` — SMS bilan (xodim aytdi).
 * Yoqish javob bermagan bo'lsa ham mashina BLOKLANGAN deb turadi —
 * «yoqildi» deyish tasdiqsiz yolg'on bo'lardi.
 */
export type EngineState =
  | 'normal'
  | 'stopPending'
  | 'stopNoReply'
  | 'blocked'
  | 'blockedSms'
  | 'resumePending'
  | 'resumeNoReply';

export interface EngineCommandFact {
  action: EngineAction;
  status: EngineCommandStatus;
  requestedAt: Date;
}

export function engineState(
  last: EngineCommandFact | null,
  now: Date,
): EngineState {
  if (!last || last.status === 'failed') return 'normal';
  const waiting =
    now.getTime() - last.requestedAt.getTime() < ENGINE_REPLY_WAIT_MS;
  if (last.action === 'stop') {
    if (last.status === 'confirmed') return 'blocked';
    if (last.status === 'manual') return 'blockedSms';
    return waiting ? 'stopPending' : 'stopNoReply';
  }
  if (last.status === 'confirmed' || last.status === 'manual') return 'normal';
  return waiting ? 'resumePending' : 'resumeNoReply';
}

/** Mashina bloklangan (yoki bloklanayotgan) — «Yoqish» tugmasi ko'rinadi. */
export function isBlockedState(state: EngineState): boolean {
  return state !== 'normal';
}

/**
 * SMS zaxirasi — ST-901 qo'llanmasi: `940` + parol (bloklash), `941` +
 * parol (yoqish). Parol standarti `0000`; o'zgartirilgan bo'lsa xodim
 * o'zi almashtiradi (parol tizimda saqlanmaydi).
 */
export function engineSmsCommand(
  action: EngineAction,
  password = '0000',
): string {
  return `${action === 'stop' ? '940' : '941'}${password}`;
}

/** Traccar buyruq turi (`/api/commands/send`). */
export const TRACCAR_ENGINE_COMMAND: Record<EngineAction, string> = {
  stop: 'engineStop',
  resume: 'engineResume',
};

/**
 * Traccar `commandResult` hodisasi — tracker buyruqqa javob berdi.
 * Javob matni `position.attributes.result` da (H02: `*HQ,…,V4,S20,…`).
 * Boshqa hodisa — `null`.
 */
export function parseCommandResult(
  body: {
    event?: { type?: unknown; eventTime?: unknown } | null;
    position?: { attributes?: { result?: unknown } | null } | null;
    device?: { uniqueId?: unknown } | null;
  },
  now: Date,
): { trackerId: string; result: string; at: Date } | null {
  if (body?.event?.type !== 'commandResult') return null;
  const raw = body.device?.uniqueId;
  const trackerId = normalizeTrackerId(
    typeof raw === 'number' ? String(raw) : raw,
  );
  if (!trackerId) return null;
  const rawResult = body.position?.attributes?.result;
  const result = (typeof rawResult === 'string' ? rawResult : '')
    .trim()
    .slice(0, 200);
  const rawAt = body.event?.eventTime;
  const at = new Date(typeof rawAt === 'string' ? rawAt : '');
  return {
    trackerId,
    result,
    at: Number.isNaN(at.getTime()) || at > now ? now : at,
  };
}
