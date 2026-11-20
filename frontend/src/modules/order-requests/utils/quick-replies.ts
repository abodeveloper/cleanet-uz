import type { QuickReply, QuickReplyVars } from '../types/order-request.types';

/**
 * Tez javoblar — SOF qoidalar (2026-11-20, rahbar: «tez javoblar mukammal
 * emas»). Matndagi so'zlar bosilganda shu mijoz va korxona ma'lumoti bilan
 * to'ladi; mijoz ruscha yozgan bo'lsa ruscha matn tushadi.
 */
export const QUICK_REPLY_TOKENS = ['{ism}', '{korxona}', '{telefon}', '{ish vaqti}'] as const;

export type ReplyLang = 'uz' | 'ru';

/**
 * Mijoz qaysi tilda yozgan: rus harflari (ы, э, ъ, щ) yoki o'zbek kirilining
 * o'z harflarisiz kirill — rus. Lotin yoki o'zbek kirili — o'zbek.
 */
export function customerLang(text: string | null | undefined): ReplyLang {
  const t = text ?? '';
  if (!/[а-яё]/i.test(t)) return 'uz';
  if (/[ўқғҳ]/i.test(t)) return 'uz';
  return 'ru';
}

/** Mijozga ketadigan matn: til tanlanadi, so'zlar to'ldiriladi. */
export function fillQuickReply(
  reply: QuickReply,
  opts: { lang: ReplyLang; name: string | null; vars: QuickReplyVars | null | undefined },
): string {
  const base = opts.lang === 'ru' && reply.textRu?.trim() ? reply.textRu : reply.text;
  const v = opts.vars;
  const values: Record<string, string | null> = {
    '{korxona}': v?.company ?? null,
    '{telefon}': v?.phone ?? null,
    '{ish vaqti}': v?.hours ? v.hours[opts.lang] : null,
  };
  let out = base;
  // Ism noma'lum — so'z oldidagi vergul/bo'shliq bilan birga tushadi:
  // «Assalomu alaykum, {ism}!» → «Assalomu alaykum!».
  out = opts.name?.trim()
    ? out.split('{ism}').join(opts.name.trim())
    : out.replace(/,?\s*\{ism\}/g, '');
  for (const [token, value] of Object.entries(values)) {
    // Kiritilmagan qiymat matnda qoladi — operator ko'rib to'ldiradi.
    if (value) out = out.split(token).join(value);
  }
  return out;
}

/** Ro'yxatda va «/» qidiruvida: ko'p ishlatilgani birinchi, keyin asl tartib. */
export function sortByUse(items: QuickReply[], uses: Record<string, number>): QuickReply[] {
  return items
    .map((q, i) => ({ q, i, n: uses[q.id] ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.q);
}

/** «/narx» — nomi yoki matnida. */
export function searchQuickReplies(items: QuickReply[], query: string): QuickReply[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (r) =>
      r.title.toLowerCase().includes(q) ||
      r.text.toLowerCase().includes(q) ||
      (r.textRu ?? '').toLowerCase().includes(q),
  );
}

/**
 * Bo'sh ro'yxatda taklif qilinadigan NAMUNALAR — rahbar bittadan qo'shadi va
 * o'zgartiradi. Narx va va'da yozilmaydi: ular korxonaga bog'liq.
 */
export const QUICK_REPLY_SAMPLES: Omit<QuickReply, 'id'>[] = [
  {
    title: 'Salomlashish',
    text: "Assalomu alaykum, {ism}! {korxona} ga yozganingiz uchun rahmat. Qanday yordam bera olamiz?",
    textRu: 'Здравствуйте, {ism}! Спасибо, что написали в {korxona}. Чем можем помочь?',
  },
  {
    title: 'Manzil va vaqt',
    text: "Buyurtmani rasmiylashtirish uchun manzilingizni va qachon olib ketishimiz qulayligini yozing.",
    textRu: 'Чтобы оформить заказ, напишите адрес и когда вам удобно, чтобы мы забрали.',
  },
  {
    title: 'Narxni aniqlash',
    text: "Narx gilamning o'lchamiga bog'liq. Taxminan necha metr va nechta gilam ekanini yozing — hisoblab aytamiz.",
    textRu: 'Цена зависит от размера ковра. Напишите примерный размер и количество — посчитаем.',
  },
  {
    title: 'Ish vaqti',
    text: 'Biz {ish vaqti} ishlaymiz. Savol bo‘lsa, {telefon} ga qo‘ng‘iroq qiling.',
    textRu: 'Мы работаем {ish vaqti}. По вопросам звоните {telefon}.',
  },
  {
    title: "Qo'ng'iroq qilamiz",
    text: "Raqamingizni yozing, operatorimiz o'zi qo'ng'iroq qilib, hammasini kelishib oladi.",
    textRu: 'Оставьте номер телефона — оператор сам позвонит и обо всём договорится.',
  },
  {
    title: 'Rahmat',
    text: "Rahmat, {ism}! Yana savol bo'lsa, shu yerga yozing.",
    textRu: 'Спасибо, {ism}! Если будут вопросы, пишите сюда.',
  },
];
