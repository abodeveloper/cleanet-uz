/**
 * Yangi o'zbek lotin alifbosi (2026-yil 21-oktabr, O'RQ–1184-sonli qonun):
 * o‘ → ö, g‘ → ğ, sh → ş, ch → ç. Qolgan harflar va tutuq belgisi (ma'no)
 * o'zgarmaydi.
 *
 * Til fayli QO'LDA YOZILMAYDI — `uz-latn` dan shu funksiya bilan hosil
 * qilinadi. Beshinchi 15 000 qatorli faylni har yangi matn bilan birga
 * yuritish va «to'rtala tilda» guardlarini kengaytirish shart emas: yangi
 * kalit `uz-latn` ga yozilishi bilan yangi alifboda ham paydo bo'ladi.
 *
 * Tegilmaydigan joylar:
 * - `{{parametr}}`, havola, `@nom` va raqam/nuqta/chiziqli texnik yozuv
 *   (`gemini-3.6-flash`, `deepseek-ai/…`);
 * - chet so'zlar (`FOREIGN_WORDS`) — «Chrome» «Çrome» bo'lib qolmasin;
 * - `s'h` (Is'hoq) — bu ş emas, ikki alohida tovush, tutuq bilan yozilgan;
 * - `locale` bo'limi — til NOMLARI o'z yozuvida qoladi (tanlovda «O‘zbek»
 *   lotin varianti «Özbek» bo'lib ko'rinmasin).
 */

/** Hozirgi yozuvda o‘/g‘ ning hamma uchraydigan belgilari. */
const APOSTROPHES = "‘ʻ'’`";

/** Kichik harfda; faqat AYNAN mos so'z (qo'shimchali o'zbek so'zi emas). */
const FOREIGN_WORDS = new Set([
  'chrome',
  'english',
  'merchant',
  'flash',
  'shop',
  'cache',
  'cached',
  'push',
  'whatsapp',
  'dashboard',
  'cash',
  'search',
  'switch',
  'short',
  'studio',
]);

/** Bo'limlar — bu yerdagi matn o'girilmaydi. */
const SKIPPED_SECTIONS = new Set(['locale']);

/** Doim tegilmaydigan bo'laklar: parametr, havola, `@nom`. */
const VERBATIM = /^(\{\{\w+\}\}|https?:\/\/|@)/u;

/**
 * Bitta o'tishda: parametr | havola | @nom | chiziq/nuqta bilan ulangan
 * zanjir | oddiy so'z.
 */
const TOKEN = new RegExp(
  `\\{\\{\\w+\\}\\}|https?:\\/\\/\\S+|@[\\w.]+|[\\p{L}\\d${APOSTROPHES}]+(?:[.\\-/_][\\p{L}\\d${APOSTROPHES}]+)+|[\\p{L}${APOSTROPHES}]+`,
  'gu',
);
const WORD = new RegExp(`[\\p{L}${APOSTROPHES}]+`, 'gu');

/**
 * Zanjir texnik yozuvmi (model nomi, fayl, domen, kod)? Nuqta yoki pastki
 * chiziq bo'lsa yoki harf bilan raqam aralash bo'lak bo'lsa — ha.
 * «3-noyabr», «qayta-qayta», «kelish/yetkazish» esa oddiy matn.
 */
function isTechnical(chain: string): boolean {
  if (chain.includes('_')) return true;
  const parts = chain.split(/[.\-/]/);
  if (parts.some((part) => /\p{L}/u.test(part) && /\d/.test(part))) return true;
  // Nuqtali: domen/fayl (`t.me`, `yandex.ru`) — lekin «F.I.Sh», «h.k.» qisqartma.
  return chain.includes('.') && parts.some((part) => part.length >= 3 || /\d/.test(part));
}
const O_MARK = new RegExp(`([OoGg])[${APOSTROPHES}]`, 'g');

const APOSTROPHE_RE = new RegExp(`[${APOSTROPHES}]`, 'g');

const BREVE: Record<string, string> = { o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' };

function convertWord(word: string): string {
  // Chet so'z qo'shimcha bilan ham keladi: «Chrome’da», «Studio’dagi».
  const stem = word.split(APOSTROPHE_RE)[0].toLowerCase();
  const bare = word.replace(APOSTROPHE_RE, '').toLowerCase();
  if (FOREIGN_WORDS.has(stem) || FOREIGN_WORDS.has(bare)) return word;
  return word
    .replace(O_MARK, (_, letter: string) => BREVE[letter])
    .replace(/[Ss][Hh]/g, (pair) => (pair[0] === 'S' ? 'Ş' : 'ş'))
    .replace(/[Cc][Hh]/g, (pair) => (pair[0] === 'C' ? 'Ç' : 'ç'));
}

/** Bitta matnni yangi alifboga o'giradi. */
export function toNewAlphabetText(text: string): string {
  return text.replace(TOKEN, (token) => {
    if (VERBATIM.test(token)) return token;
    if (/[.\-/_]/.test(token)) {
      return isTechnical(token) ? token : token.replace(WORD, convertWord);
    }
    return convertWord(token);
  });
}

function convertValue(value: unknown): unknown {
  if (typeof value === 'string') return toNewAlphabetText(value);
  if (Array.isArray(value)) return value.map(convertValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [key, convertValue(v)]),
    );
  }
  return value;
}

/** Butun til faylini o'giradi (tuzilma va kalitlar o'zgarmaydi). */
export function toNewAlphabet<T extends Record<string, unknown>>(locale: T): T {
  return Object.fromEntries(
    Object.entries(locale).map(([key, v]) => [
      key,
      SKIPPED_SECTIONS.has(key) ? v : convertValue(v),
    ]),
  ) as T;
}
