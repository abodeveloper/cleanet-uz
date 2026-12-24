import {
  DIGIT_WORDS,
  foldText,
} from '../ai-assistant/actions/action-text.util';

/** Bundan uzun ovoz eshitilmaydi: savolga ortig'i bilan yetadi, uzuni — pul. */
export const CUSTOMER_VOICE_MAX_SECONDS = 120;
export const CUSTOMER_VOICE_MAX_BYTES = 4 * 1024 * 1024;
/** Bir chatdan kuniga shuncha ovoz (mehmon ham); ortig'i — operatorga. */
export const CUSTOMER_VOICE_DAILY_CHAT = 30;
/** Korxona bo'yicha kunlik jami. */
export const CUSTOMER_VOICE_DAILY_COMPANY = 200;

const DAY_MS = 24 * 3_600_000;

/**
 * Ovoz chaqiruvlari sanog'i — yuklab olishdan OLDIN band qilinadi, shuning
 * uchun bir vaqtda kelgan o'nlab ovoz ham chegaradan o'tib ketmaydi. Jarayon
 * xotirasida (bitta server, `aiBusy` kabi): qayta ishga tushsa nol. Rad
 * etilgan variant — jurnaldan sanash: qator ovozdan KEYIN yoziladi.
 */
export class CustomerVoiceQuota {
  private readonly used = new Map<string, number[]>();

  take(companyId: string, chatId: string, now = Date.now()): boolean {
    const chat = this.fresh(`${companyId}:${chatId}`, now);
    const company = this.fresh(companyId, now);
    if (
      chat.length >= CUSTOMER_VOICE_DAILY_CHAT ||
      company.length >= CUSTOMER_VOICE_DAILY_COMPANY
    ) {
      return false;
    }
    chat.push(now);
    company.push(now);
    this.used.set(`${companyId}:${chatId}`, chat);
    this.used.set(companyId, company);
    return true;
  }

  private fresh(key: string, now: number): number[] {
    const list = (this.used.get(key) ?? []).filter((t) => now - t < DAY_MS);
    if (!list.length) this.used.delete(key);
    return list;
  }
}

/**
 * Ovozni matnga aylantirish ko'rsatmasi. Raqam bilan yozdiriladi: narx va
 * manzil tekshiruvi (`groundedEstimate`) mijoz matnidan RAQAM qidiradi.
 */
export const CUSTOMER_VOICE_HINT =
  'The speaker is a customer of a carpet cleaning company in Uzbekistan and speaks Uzbek or Russian. ' +
  'Never translate: write Uzbek in Latin script and Russian in Cyrillic script. ' +
  'Write all numbers, sizes and phone numbers with digits (for example "3 ga 4", "2,5 metr", "2 ta gilam"). ' +
  'Do not guess: if the speech is unintelligible, return an empty string.';

const bare = (w: string) => foldText(w).replace(/[,.;:!?]+$/u, '');
const MEASURE =
  /^(ta|dona|kg|kilo|kilogramm?|m2|m²|kv|kvadrat|metr|metrga|metrlik|metrli)$/;

type Num = { value: number; next: number; by: boolean };

/** `at` dagi son so'zlari: «to'rt yarim» → 4.5, «uchga» → 3 («ga» bilan). */
function numberAt(parts: string[], at: number): Num | null {
  let value = 0;
  let seen = false;
  let i = at;
  while (i < parts.length) {
    const word = bare(parts[i]);
    if (word in DIGIT_WORDS && (!seen || (value >= 10 && value % 10 === 0))) {
      if (seen && DIGIT_WORDS[word] >= 10) break;
      value += DIGIT_WORDS[word];
      seen = true;
      i += 2;
      if (/[,.;:!?]$/.test(parts[i - 2])) break;
      continue;
    }
    const by = /^(.+?)(?:ga|ka)$/.exec(word)?.[1];
    if (by && by in DIGIT_WORDS && (!seen || value % 10 === 0)) {
      return { value: value + DIGIT_WORDS[by], next: i + 2, by: true };
    }
    if (seen && (word === 'yarim' || word === 'yarimga')) {
      return { value: value + 0.5, next: i + 2, by: word === 'yarimga' };
    }
    break;
  }
  return seen ? { value, next: i, by: false } : null;
}

/**
 * Azure va ba'zan Gemini o'lchamni SO'Z bilan yozadi: «uchga to'rt» →
 * «3 ga 4», «ikkita gilam» → «2 ta gilam». Faqat o'lchov yoki «A ga B»
 * yonida — «bir gilam bor edi» tegilmaydi. Faqat ovozdan kelgan matnga.
 */
export function spokenSizesToDigits(text: string): string {
  const parts = text.split(/(\s+)/);
  const out: string[] = [];
  const show = (n: number) => String(n).replace('.', ',');
  const tail = (i: number) => /[,.;:!?]+$/.exec(parts[i] ?? '')?.[0] ?? '';
  let i = 0;
  while (i < parts.length) {
    const together = /^(.+?)(ta|tasi)$/.exec(bare(parts[i]));
    if (i % 2 === 0 && together && together[1] in DIGIT_WORDS) {
      out.push(`${DIGIT_WORDS[together[1]]} ${together[2]}${tail(i)}`);
      i += 1;
      continue;
    }
    const a = i % 2 === 0 ? numberAt(parts, i) : null;
    if (!a) {
      out.push(parts[i]);
      i += 1;
      continue;
    }
    // «uchga to'rt», «uch metrga to'rt metr», «uch ga to'rt».
    const link = bare(parts[a.next] ?? '');
    const linked = a.by || link === 'ga' || link === 'metrga';
    const b = linked ? numberAt(parts, a.by ? a.next : a.next + 2) : null;
    if (b) {
      out.push(`${show(a.value)} ga ${show(b.value)}${tail(b.next - 2)}`);
      i = b.next - 1;
      continue;
    }
    if (!a.by && !tail(a.next - 2) && MEASURE.test(link)) {
      out.push(show(a.value));
      i = a.next - 1;
      continue;
    }
    out.push(parts[i]);
    i += 1;
  }
  return out.join('');
}

/** Brauzer yozuvi turi (`MediaRecorder`); boshqa fayl — `null`. */
export function browserAudioMime(raw: string | undefined): string | null {
  const mime = (raw ?? '').split(';')[0].trim().toLowerCase();
  // Ba'zi brauzer webm ovozni «video/webm» deb yuboradi.
  if (mime === 'video/webm') return 'audio/webm';
  if (mime === 'audio/x-m4a' || mime === 'audio/m4a') return 'audio/mp4';
  return ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav'].includes(mime)
    ? mime
    : null;
}

/** Ovozdan kelgan matn: bir qator, raqamlar bilan; ma'nosiz bo'lsa `null`. */
export function heardText(raw: string): string | null {
  const text = spokenSizesToDigits(raw.replace(/\s+/g, ' ').trim()).slice(
    0,
    1000,
  );
  return (text.match(/[\p{L}\d]/gu) ?? []).length >= 2 ? text : null;
}
