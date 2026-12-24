/** Telegram Update tipining kerakli qismlari. */
export interface TgUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  /** Telegram ilovasining tili (`ru`, `uz`, `en` …). */
  language_code?: string;
}

export interface TgChat {
  id: number;
  type: string;
}

export interface TgContact {
  phone_number: string;
  first_name?: string;
  user_id?: number;
}

export interface TgLocation {
  latitude: number;
  longitude: number;
}

export interface TgMessage {
  message_id: number;
  from?: TgUser;
  chat: TgChat;
  text?: string;
  contact?: TgContact;
  location?: TgLocation;
  /** Ovozli xabar — mijoz AI'si eshitadi (`customer-voice-rules.ts`). */
  voice?: {
    file_id?: string;
    duration?: number;
    mime_type?: string;
    file_size?: number;
  };
  /** Qolgan media — faqat bor-yo'qligi kerak (`mediaKindOf`); yuklanmaydi. */
  audio?: unknown;
  video_note?: unknown;
  photo?: unknown[];
  video?: unknown;
  document?: unknown;
  /** Media ostidagi matn. */
  caption?: string;
  forward_origin?: unknown;
  forward_date?: number;
  forward_from?: TgUser;
  reply_markup?: unknown;
}

export interface TgCallbackQuery {
  id: string;
  from: TgUser;
  message?: TgMessage;
  data?: string;
}

export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  edited_message?: TgMessage;
  callback_query?: TgCallbackQuery;
}

export function normalizeUzPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let local = digits;
  if (digits.startsWith('998') && digits.length >= 12) {
    local = digits.slice(3, 12);
  } else if (digits.startsWith('8') && digits.length === 10) {
    local = digits.slice(1);
  } else if (digits.length === 9) {
    local = digits;
  } else if (digits.length > 9) {
    local = digits.slice(-9);
  }
  if (local.length !== 9) return null;
  // Faqat raqamlar (0–9); operator kodi 9x / 33 / 88 / 71 …
  if (!/^\d{9}$/.test(local)) return null;
  return `+998${local}`;
}

/** Taqqoslash uchun oxirgi 9 raqam (format farqlarini hisobga oladi). */
export function uzPhoneLocalDigits(raw: string): string | null {
  const normalized = normalizeUzPhone(raw);
  return normalized ? normalized.slice(-9) : null;
}
