import { isWaiverTypeId, type WaiverTypeId } from './waiver-type-ids';

/**
 * Bazaga saqlangan eski avto-izohlar (tur nomi yoki tavsifi).
 * Displayda joriy tilning description’i ko‘rsatiladi — bu qatorlar
 * «qo‘shimcha izoh» emas.
 */
const STORED_TYPE_PHRASES: Record<Exclude<WaiverTypeId, 'other'>, string[]> = {
  threshold: [
    'Limit ichida',
    'Лимит ичида',
    'В пределах лимита',
    'Within limit',
    'Izohsiz limit ichidagi kichik kechish',
    'Изоҳсиз лимит ичидаги кичик кечиш',
    'Небольшое списание в пределах лимита без комментария',
    'Small waiver under the no-comment limit',
  ],
  uncollectible: [
    'Pul olib bo‘lmadi',
    'Mijozdan pul olib bo‘lmadi',
    'Пул олиб бўлмади',
    'Не удалось взыскать',
    'Uncollectible',
    'Mijozdan undirib bo‘lmadi yoki topilmadi',
    'Мижоздан ундириб бўлмади ёки топилмади',
    'Не удалось получить деньги с клиента',
    'Could not collect from the customer',
  ],
  goodwill: [
    'Ixtiyoriy kechish',
    'Ихтиёрий кечиш',
    'Добровольное списание',
    'Goodwill waiver',
    'Mijoz uchun ataylab kechildi',
    'Мижоз учун атайлаб кечилди',
    'Списано намеренно для клиента',
    'Waived intentionally for the customer',
  ],
  quality: [
    'Sifat / shikoyat',
    'Сифат / шикоят',
    'Качество / жалоба',
    'Quality / complaint',
    'Sifat muammosi yoki shikoyat sababli',
    'Сифат муаммоси ёки шикоят сабабли',
    'Из‑за качества или жалобы',
    'Due to quality issue or complaint',
  ],
  error: [
    'Xato hisob',
    'Хато ҳисоб',
    'Ошибка начисления',
    'Billing error',
    'Noto‘g‘ri hisob yoki xato yozuv',
    'Нотўғри ҳисоб ёки хато ёзув',
    'Неверный расчёт или ошибка ввода',
    'Incorrect charge or data entry error',
  ],
};

function fold(value: string): string {
  return value
    .trim()
    .replace(/['‘’ʻʼ]/g, "'")
    .replace(/‑/g, '-')
    .toLowerCase();
}

function stripKnownPrefix(reason: string, prefixes: string[]): string | null {
  const folded = fold(reason);
  for (const prefix of prefixes) {
    const p = fold(prefix);
    if (!p) continue;
    if (folded === p) return '';
    if (
      folded.startsWith(`${p}:`) ||
      folded.startsWith(`${p} -`) ||
      folded.startsWith(`${p} —`)
    ) {
      const cut = reason.slice(prefix.length).replace(/^[\s:—\-]+/u, '').trim();
      return cut;
    }
  }
  return null;
}

type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

/**
 * Tur badge’ida nom bor; izohda shu turning tavsifi (description) chiqadi.
 * Foydalanuvchi qo‘shimcha yozgan bo‘lsa — tavsifdan keyin qo‘shiladi.
 */
export function formatWaiverReason(
  type: string | null | undefined,
  stored: string | null | undefined,
  t: TranslateFn,
): string {
  const reason = (stored ?? '').trim();
  if (!isWaiverTypeId(type) || type === 'other') {
    return reason || '—';
  }

  const hint = t(`waiver.typeHints.${type}`);
  const title = t(`waiver.types.${type}`);
  const prefixes = [
    title,
    hint,
    ...(STORED_TYPE_PHRASES[type] ?? []),
  ].filter(Boolean);

  const extra = stripKnownPrefix(reason, prefixes);
  if (extra === '') return hint;
  if (extra == null) {
    return reason ? `${hint} · ${reason}` : hint;
  }
  return extra ? `${hint} · ${extra}` : hint;
}
