/**
 * O'zbekcha lotin matnni kirillga o'giradi (saytning «ЎЗ» nusxasi).
 * Kirill matn ALOHIDA yozilmaydi — lotin matndan hosil bo'ladi, shuning uchun
 * yangi matn faqat lotinga yoziladi va ikkala nusxa ajralib ketmaydi.
 *
 * Brend va texnik nomlar (Cleanet, AI, Click, GPS, QR …) o'girilmaydi.
 */
const KEEP = new Set(['Cleanet', 'AI', "AI'dan", "AI'ga", 'Click', 'GPS', 'QR', 'Excel', 'Direct', 'Wi-Fi', 'UZ', 'RU']);

const PAIRS: [string, string][] = [
  ["yo'", 'йў'],
  ["o'", 'ў'],
  ["g'", 'ғ'],
  ['sh', 'ш'],
  ['ch', 'ч'],
  ['yo', 'ё'],
  ['yu', 'ю'],
  ['ya', 'я'],
  ['ye', 'е'],
];

const SINGLE: Record<string, string> = {
  a: 'а', b: 'б', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м',
  n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', c: 'с', w: 'в',
};

const APOS = /[''ʻʼ`]/g;
const isUpper = (ch: string) => ch !== ch.toLowerCase();

const caseLike = (src: string, out: string) => {
  if (!isUpper(src[0])) return out;
  // «SH» → «Ш», «Sh» → «Ш»: faqat birinchi harf katta bo'ladi.
  return out[0].toUpperCase() + out.slice(1);
};

/**
 * Lotinda bir xil yozilib, kirillda boshqacha yoziladigan o'zak so'zlar
 * (asosan rus tilidan kirganlar). So'z boshida topiladi, qolgan qismi
 * (qo'shimcha) odatdagidek o'giriladi: «tsexingiz» → «цехингиз».
 */
const STEMS: [RegExp, string][] = [
  // «tsex» (egasi, 2026-12-21) — kirillda baribir «цех».
  [/^tsex/i, 'цех'],
  [/^sex/i, 'цех'],
  [/^tracker/i, 'трекер'],
  [/^demo'?/i, 'демо'],
  [/^aksiya/i, 'акция'],
  [/^kompyuter/i, 'компьютер'],
  [/^noyabr/i, 'ноябрь'],
  [/^oktabr/i, 'октябрь'],
  [/^dekabr/i, 'декабрь'],
  [/^sentabr/i, 'сентябрь'],
  [/^dispetcher/i, 'диспетчер'],
];

const word = (w: string): string => {
  if (KEEP.has(w) || /^[A-Z]{2,}$/.test(w) || /\d/.test(w)) return w;
  for (const [re, cyr] of STEMS) {
    const m = re.exec(w);
    if (m) {
      const head = isUpper(w[0]) ? cyr[0].toUpperCase() + cyr.slice(1) : cyr;
      const tail = w.slice(m[0].length).replace(/^['''ʻʼ`]/, '');
      return head + (tail ? word(tail.toLowerCase()) : '');
    }
  }
  const s = w.replace(APOS, "'");
  let out = '';
  for (let i = 0; i < s.length; ) {
    const rest = s.slice(i).toLowerCase();
    const pair = PAIRS.find(([lat]) => rest.startsWith(lat));
    if (pair) {
      out += caseLike(s.slice(i, i + pair[0].length), pair[1]);
      i += pair[0].length;
      continue;
    }
    const ch = s[i];
    const low = ch.toLowerCase();
    if (low === 'e' && (i === 0 || !/[a-z']/i.test(s[i - 1]))) {
      out += isUpper(ch) ? 'Э' : 'э';
    } else if (ch === "'") {
      // «Instagram'da», «Telegram'ga»: bosh harfli nomdan keyingi qo'shimcha —
      // kirillda tutuqsiz yoziladi. «ma'lumot», «san'at» — tutuq belgisi.
      const foreignSuffix = isUpper(s[0]) && /[b-df-hj-np-tv-z]/i.test(s[i - 1] ?? '');
      if (!foreignSuffix) out += 'ъ';
    } else if (SINGLE[low]) {
      out += isUpper(ch) ? SINGLE[low].toUpperCase() : SINGLE[low];
    } else {
      out += ch;
    }
    i += 1;
  }
  return out;
};

/** Matndagi har lotin so'zni o'giradi; tinish belgilari va raqamlar o'zgarmaydi. */
export const toCyrillic = (text: string): string =>
  text.replace(/[A-Za-z][A-Za-z0-9''ʻʼ`-]*/g, (w) => {
    // Javon/joy kodi («A2», «B») — lotinda qoladi.
    if (/^[A-Z]\d*$/.test(w)) return w;
    // «AI'dan» kabi brend + qo'shimcha: brend qismi lotinda qoladi.
    const m = /^(Cleanet|AI|Click|GPS|QR|Excel|Direct)(['''ʻʼ`].+)$/.exec(w);
    if (m) return m[1] + word(m[2].slice(1)).replace(/^/, "'");
    return w.split('-').map(word).join('-');
  });

/** Kalitlar o'girilmaydi: havola, ikonka, ohang va identifikatorlar. */
const SKIP_KEYS = new Set(['href', 'id', 'icon', 'tone', 'slug', 'screen', 'kind']);

/** Ob'ektdagi barcha matn qiymatlarini kirillga o'giradi (kalitlarni emas). */
export const cyrillize = <T>(value: T, key?: string): T => {
  if (typeof value === 'string') {
    if ((key && SKIP_KEYS.has(key)) || value.startsWith('/') || value.startsWith('http')) return value;
    return toCyrillic(value) as T;
  }
  if (Array.isArray(value)) return value.map((v) => cyrillize(v)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cyrillize(v, k)])) as T;
  }
  return value;
};
