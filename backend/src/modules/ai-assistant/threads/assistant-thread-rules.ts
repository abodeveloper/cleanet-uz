/**
 * Suhbatlarni saqlash qoidalari. Sof.
 */

/** Suhbat shuncha kun saqlanadi (oxirgi xabardan). */
export const THREAD_KEEP_DAYS = 30;
/** O'chirilgan suhbat «Qaytarish» uchun shuncha turadi. */
export const THREAD_UNDO_HOURS = 24;
/** Bitta suhbatda ko'pi bilan shuncha xabar (eskisi tushib qoladi). */
export const THREAD_MAX_MESSAGES = 40;
/** Bitta suhbat JSON hajmi — buzilgan / haddan katta yozuv bazani to'ldirmasin. */
export const THREAD_MAX_BYTES = 400_000;
/** Ro'yxatda ko'pi bilan. */
export const THREAD_LIST_LIMIT = 100;

/** Xabarning saqlanadigan shakli — faqat ma'lum maydonlar. */
const KEEP_FIELDS = [
  'id',
  'role',
  'text',
  'isError',
  'error',
  'retryText',
  'stopped',
  // Karta natijasi xabari va «kartani tekshiring» matni.
  'result',
  'cardPrompt',
  'links',
  'actions',
  'suggestions',
  'charts',
  // Vizual blok (OpenUI Lang) va uning matndagi joyi — qayta ochilganda ham chizilsin.
  'ui',
  'uiAt',
  'logId',
  'feedback',
  'meta',
] as const;

export function cleanMessages(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (m): m is Record<string, unknown> =>
        !!m &&
        typeof m === 'object' &&
        (m as { role?: unknown }).role !== undefined &&
        ['user', 'assistant'].includes(
          String((m as { role?: unknown }).role),
        ) &&
        typeof (m as { text?: unknown }).text === 'string',
    )
    .slice(-THREAD_MAX_MESSAGES)
    .map((m) =>
      Object.fromEntries(
        KEEP_FIELDS.filter((k) => m[k] !== undefined).map((k) => [
          k,
          k === 'text' || k === 'ui' ? String(m[k]).slice(0, 20_000) : m[k],
        ]),
      ),
    );
}

/** Ro'yxat nomi: xodim qo'ygani yoki birinchi savol. */
export function firstQuestionOf(
  messages: Array<Record<string, unknown>>,
): string {
  const first = messages.find((m) => m.role === 'user');
  const text = typeof first?.text === 'string' ? first.text.trim() : '';
  return text.replace(/\s+/g, ' ').slice(0, 200);
}

/** Tutuq belgisining hamma yozilishi bitta: «to'liq» «to‘liq» ni ham topsin. */
const APOSTROPHES = '‘’ʻʼ`´';
export const foldApostrophes = (s: string) =>
  s.replace(new RegExp(`[${APOSTROPHES}]`, 'g'), "'");

/** Xuddi shu — SQL ustunida (`foldApostrophes` bilan bir xil bo'lsin). */
export const foldSql = (expr: string) =>
  `translate(${expr}, '${APOSTROPHES}', '${"''".repeat(APOSTROPHES.length)}')`;

/** Topilgan joy: so'z atrofidagi qisqa matn (belgilash alomatlarisiz). */
export function snippetOf(text: string, q: string): string | null {
  const plain = text
    .replace(/[*_#`|>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const needle = foldApostrophes(q.trim().slice(0, 100)).toLowerCase();
  const at = foldApostrophes(plain).toLowerCase().indexOf(needle);
  if (!needle || at < 0) return null;
  const from = Math.max(0, at - 30);
  const to = Math.min(plain.length, at + needle.length + 70);
  return `${from > 0 ? '…' : ''}${plain.slice(from, to).trim()}${
    to < plain.length ? '…' : ''
  }`;
}

/** Qidiruv so'zi — LIKE belgilari qochiriladi. */
export function likePattern(q: string): string {
  return `%${foldApostrophes(q)
    .trim()
    .slice(0, 100)
    .replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
