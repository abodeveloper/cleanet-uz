import { foldText } from '../ai-assistant/actions/action-text.util';
import {
  SERVICE_ITEM_KINDS,
  localizedService,
  serviceGroupKey,
  serviceItemKind,
} from '../../common/settings/service-catalog';
import { inScript } from './customer-bot-ai-rules';
import { itemWords, variantSaid } from './estimate-options';
import type { CustomerAiService, ReplyLang } from './customer-bot-ai-rules';

/**
 * Narxlar ro'yxati — BUYUM, ostida TURLARI aniq narxi bilan, arzonidan
 * qimmatiga. Ro'yxatni model emas, server tuzadi: model «ko'pi bilan 6 qator»
 * qoidasi bilan 12 buyumdan 6 tasini va faqat eng arzon narxini aytgan, mijoz
 * «qolganini yuvishmaydi» deb o'ylardi (egasi, 2026-12-26). Botdagi «Narxlar»,
 * AI javobi, Kabinet suhbati va Instagram — bitta manba.
 * Rad etilgan: faqat oraliq («12 000 – 40 000») — egasi «turlari bilan aniq»
 * dedi; oraliq faqat xabar sig'maganda (Instagram 1000 bayt).
 */
export type PriceGroup = {
  key: string;
  item: string;
  unit: string;
  /** «Palos: 12 000 so'm» yoki «Bolalar uchun: yupqa 40 000, qalin 50 000 so'm». */
  rows: string[];
  /** Turi yo'q yagona xizmat — narxi sarlavha yonida. */
  single: string | null;
  range: string;
};

type Lang = 'uz' | 'ru';
type Mode = 'workshop' | 'on_site';

const VARIANT = /\(([^()]+)\)\s*$/;
const pick = (lang: Lang, uz: string, ru: string) => (lang === 'ru' ? ru : uz);
const money = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function unitText(unit: string, lang: Lang): string {
  if (unit === 'sq_meter') return pick(lang, '1 m² uchun', 'за 1 м²');
  if (unit === 'kg') return pick(lang, '1 kg uchun', 'за 1 кг');
  return pick(lang, 'donasi', 'за штуку');
}

const priceIn = (s: CustomerAiService, mode: Mode): number =>
  mode === 'on_site' ? (s.onSitePrice ?? s.price) : s.price;

const groupKey = (s: CustomerAiService) =>
  `${serviceGroupKey(s)}|${s.unitType}`;

function label(s: CustomerAiService, lang: Lang) {
  const t = localizedService(s, lang);
  return {
    item: t.baseItemName,
    variant: t.variantName ?? VARIANT.exec(s.name)?.[1]?.trim() ?? null,
    parts: t.parts,
  };
}

function groupOf(
  list: CustomerAiService[],
  mode: Mode,
  lang: Lang,
): PriceGroup {
  const som = pick(lang, 'so‘m', 'сум');
  const agreed = pick(lang, 'narxi kelishiladi', 'цена по договорённости');
  const sorted = [...list].sort(
    (a, b) =>
      (priceIn(a, mode) || Infinity) - (priceIn(b, mode) || Infinity) ||
      a.name.localeCompare(b.name),
  );
  const labels = sorted.map((s) => label(s, lang));
  const amount = (s: CustomerAiService) => {
    const p = priceIn(s, mode);
    if (!(p > 0)) return agreed;
    const express =
      mode === 'workshop' && s.expressPrice && s.expressPrice !== p
        ? `, ${pick(lang, 'tezkor', 'срочно')} ${money(s.expressPrice)}\u00a0${som}`
        : '';
    return `${money(p)}\u00a0${som}${express}`;
  };
  const paid = sorted.map((s) => priceIn(s, mode)).filter((p) => p > 0);
  const [low, high] = [paid[0], paid[paid.length - 1]];
  const range = !paid.length
    ? agreed
    : low === high
      ? `${money(low)}\u00a0${som}`
      : `${money(low)} – ${money(high)}\u00a0${som}`;
  const base = {
    key: groupKey(sorted[0]),
    item: labels[0].item,
    unit: unitText(sorted[0].unitType, lang),
    range,
  };
  if (sorted.length === 1) {
    const v = labels[0].variant;
    return v
      ? { ...base, single: null, rows: [`${v}: ${amount(sorted[0])}`] }
      : { ...base, single: amount(sorted[0]), rows: [] };
  }
  // O'lcham × tur (ko'rpa: 3 o'lcham, 3 tur) — har o'lcham bitta qator.
  const sizes = new Set(labels.map((l) => l.parts?.size));
  const types = new Set(labels.map((l) => l.parts?.type));
  const grid =
    labels.every((l) => l.parts) &&
    sizes.size > 1 &&
    types.size > 1 &&
    sorted.every(
      (s) => priceIn(s, mode) > 0 && (mode === 'on_site' || !s.expressPrice),
    );
  const rows = grid
    ? [...sizes].map(
        (size) =>
          `${size}: ${sorted
            .flatMap((s, i) =>
              labels[i].parts!.size === size
                ? [
                    `${lowerFirst(labels[i].parts!.type)}\u00a0${money(priceIn(s, mode))}`,
                  ]
                : [],
            )
            .join(', ')}\u00a0${som}`,
      )
    : sorted.map(
        (s, i) =>
          `${labels[i].variant ?? localizedService(s, lang).name}: ${amount(s)}`,
      );
  return { ...base, single: null, rows };
}

export function priceGroups(
  services: CustomerAiService[],
  mode: Mode,
  lang: Lang,
): PriceGroup[] {
  const groups = new Map<string, CustomerAiService[]>();
  for (const s of services) {
    const key = groupKey(s);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups.values()]
    .map((list) => ({
      kind: SERVICE_ITEM_KINDS.indexOf(serviceItemKind(list[0])),
      group: groupOf(list, mode, lang),
    }))
    .sort((a, b) => a.kind - b.kind || a.group.item.localeCompare(b.group.item))
    .map((x) => x.group);
}

const escHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Mijoz so'ramasdan bilishi kerak bo'lgan shartlar. */
export type ServiceTerms = {
  /** Olib ketish va yetkazib berish bepul (`tripIsFree`). */
  freeTrip: boolean;
  /** Joyida yuvishda yuvuvchining kelishi bepul (`visitIsFree`). */
  freeVisit?: boolean;
  /** Tayyor bo'lish muddati (ish kuni); `null` — operator aytadi. */
  leadDays: number | null;
};

const TRIP_RE =
  /olib\s+(ket|kel)|yetkaz|eltib|олиб\s+(кет|кел)|етказ|элтиб|доставк|вывоз|забор|забер|привоз/iu;
const VISIT_RE =
  /(yuvuvchi|usta|xodim)\p{L}*\s+(kel|bor|chiq)|joyida\s+yuvish|ювувчи\p{L}*\s+(кел|бор)|выезд|при[её]зд|мойщик|мастер/iu;
const PAID_RE =
  /pullik|haq\s+ol|пуллик|платн|\d[\d\s\u00a0]*\s*(so['‘’`ʻ]?m|ming|сўм|сум|минг|тыс)/iu;

/**
 * Tizimda olib ketish uchun mijozdan alohida haq olinmaydi — bepul (egasi,
 * 2026-12-26: «bepul deb aytib o'tsin»). Korxona O'Z matnida haq yoki shart
 * yozgan bo'lsa («100 ming so'mdan ko'p buyurtmada bepul») — bepul DEYILMAYDI.
 */
export function tripIsFree(
  faq: { q: string; a: string }[],
  texts: (string | null | undefined)[],
): boolean {
  return notCharged(TRIP_RE, faq, texts);
}

/** Yuvuvchining kelishi — xizmat narxi ichida (egasi, 2026-12-26); shart bir xil. */
export function visitIsFree(
  faq: { q: string; a: string }[],
  texts: (string | null | undefined)[],
): boolean {
  return notCharged(VISIT_RE, faq, texts);
}

function notCharged(
  what: RegExp,
  faq: { q: string; a: string }[],
  texts: (string | null | undefined)[],
): boolean {
  const paid = (about: string, text: string) =>
    what.test(about) && PAID_RE.test(text);
  return !(
    faq.some((x) => paid(`${x.q} ${x.a}`, x.a)) ||
    texts.some((t) =>
      (t ?? '').split(/(?<=[.!?])\s+|\n/).some((line) => paid(line, line)),
    )
  );
}

export const freeTripText = (lang: Lang): string =>
  pick(
    lang,
    'Olib ketish va yetkazib berish bepul.',
    'Вывоз и доставка бесплатно.',
  );

export const freeVisitText = (lang: Lang): string =>
  pick(lang, 'Yuvuvchining kelishi bepul.', 'Выезд мойщика бесплатный.');

/**
 * Xizmat TURLARI va har birida nimalar yuvilishi — narxlardan OLDIN (egasi,
 * 2026-12-26: «birinchi xizmat turlari haqida ma'lumot, keyin xizmatlar, keyin
 * narxlari»): yangi mijoz «olib ketib» va «joyida» farqini bilmay turib
 * narxlarni o'qirdi. Korxonada bitta tur bo'lsa — faqat o'sha.
 */
export function serviceKindsText(
  services: CustomerAiService[],
  lang: Lang,
  html = false,
  terms: ServiceTerms = { freeTrip: false, leadDays: null },
): string {
  const b = (s: string) => (html ? `<b>${escHtml(s)}</b>` : s);
  const items = (list: CustomerAiService[], mode: Mode) =>
    [
      ...new Set(
        priceGroups(list, mode, lang).map((g) => g.item.toLowerCase()),
      ),
    ].join(', ');
  const kinds = [
    {
      list: services.filter((s) => s.workshop),
      mode: 'workshop' as const,
      title: pick(lang, 'Olib ketib yuvish', 'Стирка с вывозом'),
      about: pick(
        lang,
        'Buyumni uyingizdan olib ketamiz, yuvib quritamiz va qaytarib beramiz.',
        'Заберём вещи из дома, постираем, высушим и привезём обратно.',
      ),
      more: [
        ...(terms.freeTrip ? [freeTripText(lang)] : []),
        ...(terms.leadDays
          ? [
              pick(
                lang,
                `Odatda ${terms.leadDays} ish kunida tayyor bo‘ladi.`,
                `Срок: обычно ${terms.leadDays} раб. дн.`,
              ),
            ]
          : []),
      ],
    },
    {
      list: services.filter((s) => s.onSite),
      mode: 'on_site' as const,
      title: pick(lang, 'Joyida yuvish', 'Чистка на месте'),
      about: pick(
        lang,
        'Yuvuvchi uyingizga kelib, buyumni o‘sha yerda yuvadi.',
        'Мойщик приедет к вам и почистит прямо дома.',
      ),
      more: terms.freeVisit ? [freeVisitText(lang)] : [],
    },
  ].filter((k) => k.list.length);
  const what = pick(lang, 'Yuvamiz', 'Чистим');
  const blocks = kinds.map((k, i) =>
    [
      b(kinds.length > 1 ? `${i + 1}. ${k.title}` : k.title),
      k.about,
      ...(k.more.length ? [b(k.more.join(' '))] : []),
      (html ? escHtml : String)(`${what}: ${items(k.list, k.mode)}.`),
    ].join('\n'),
  );
  return [
    ...(kinds.length > 1
      ? [pick(lang, 'Bizda ikki xil xizmat bor:', 'У нас два вида услуг:')]
      : []),
    ...blocks,
  ].join('\n\n');
}

/**
 * Ro'yxat matni. `fits` — xabar chegarasi: to'lig'i sig'masa har buyumga bitta
 * qator (oraliq), u ham sig'masa — sig'gancha (chala gap emas, butun qatorlar).
 */
export function priceListText(
  services: CustomerAiService[],
  lang: Lang,
  opts: {
    html?: boolean;
    fits?: (text: string) => boolean;
    /** Umumiy savol: narxdan oldin xizmat turlari (`serviceKindsText`). */
    intro?: boolean;
    terms?: ServiceTerms;
  } = {},
): string {
  const e = opts.html ? escHtml : (s: string) => s;
  const b = (s: string) => (opts.html ? `<b>${escHtml(s)}</b>` : s);
  const fits = opts.fits ?? (() => true);
  const intro = opts.intro
    ? `${serviceKindsText(services, lang, opts.html, opts.terms)}\n\n${b(pick(lang, 'Narxlari', 'Цены'))}\n\n`
    : '';
  const workshop = services.filter((s) => s.workshop);
  // Ikkala usulda narxi bir xil buyum ikki marta yozilmaydi (matras ikki
  // bo'limda bir xil turardi) — sarlavhasida «joyida ham».
  const onSite = services.filter(
    (s) => s.onSite && (!s.workshop || priceIn(s, 'on_site') !== s.price),
  );
  const both = new Set(
    workshop.filter((s) => s.onSite && !onSite.includes(s)).map(groupKey),
  );
  const mark = (groups: PriceGroup[]) =>
    groups.map((g) =>
      both.has(g.key)
        ? {
            ...g,
            unit: `${g.unit}${pick(lang, ', joyida ham yuvamiz', ', чистим и на месте')}`,
          }
        : g,
    );
  const sections: { title: string; groups: PriceGroup[] }[] =
    workshop.length && onSite.length
      ? [
          {
            title: pick(lang, 'Olib ketib yuvish', 'Стирка с вывозом'),
            groups: mark(priceGroups(workshop, 'workshop', lang)),
          },
          {
            title: pick(lang, 'Joyida yuvish', 'Чистка на месте'),
            groups: priceGroups(onSite, 'on_site', lang),
          },
        ]
      : [
          {
            title: '',
            groups: workshop.length
              ? mark(priceGroups(workshop, 'workshop', lang))
              : priceGroups(onSite, 'on_site', lang),
          },
        ];
  const build = (group: (g: PriceGroup) => string, gap: string) =>
    sections.map((s) =>
      [
        ...(s.title ? [b(s.title.toUpperCase())] : []),
        s.groups.map(group).join(gap),
      ].join(gap),
    );
  const full = build(
    (g) =>
      g.single
        ? `${b(g.item)}, ${e(g.unit)}: ${e(g.single)}`
        : [
            `${b(g.item)}, ${e(g.unit)}`,
            ...g.rows.map((r) => `• ${e(r)}`),
          ].join('\n'),
    '\n\n',
  ).join('\n\n');
  if (fits(intro + full)) return intro + full;
  const short = build(
    (g) => `• ${e(g.item)}, ${e(g.unit)}: ${e(g.range)}`,
    '\n',
  ).join('\n\n');
  if (fits(intro + short)) return intro + short;
  const lines = short.split('\n');
  while (lines.length > 1 && !fits(lines.join('\n'))) lines.pop();
  return lines.join('\n');
}

// ─── AI javobidagi ro'yxat ─────────────────────────────────────────────

export type PriceAnswer = {
  services: CustomerAiService[];
  /** Ro'yxatdan oldingi gap (modelniki) — bo'lmasa sarlavha. */
  lead: string;
  /** Ro'yxatdan keyingi gap va savol. */
  tail: string;
  all: boolean;
  terms?: ServiceTerms;
};

const words = (text: string) => foldText(text).split(/[^\p{L}\d]+/u);
/** «Hamma xizmatlaringiz», «yana nimalar yuvasiz» — bitta buyum emas. */
const GENERAL_RE =
  /(?<!\p{L})(hamma|barcha|boshqa|yana|xizmat|nima|narxlar|ҳамма|хамма|барча|бошқа|бошка|яна|хизмат|нима|нархлар|все|всё|другие|услуг|цены|прайс)/iu;

/** Mijoz AYTGAN buyumlar: «ko'rpacha» — ko'rpa emas (eng uzun mos nom). */
export function saidGroups(
  services: CustomerAiService[],
  text: string,
): Set<string> {
  const names = new Map<string, string>();
  for (const s of services) {
    for (const lang of ['uz', 'ru'] as const) {
      const first = words(localizedService(s, lang).baseItemName)[0] ?? '';
      if (first.length >= 4) names.set(`${lang}:${groupKey(s)}`, first);
    }
  }
  const out = new Set<string>();
  for (const w of itemWords(text, services)) {
    const hits = [...names].filter(([, n]) => w.startsWith(n));
    const best = Math.max(0, ...hits.map(([, n]) => n.length));
    for (const [k, n] of hits) if (n.length === best) out.add(k.slice(3));
  }
  return out;
}

/** Aytilgan buyumlar nomi (javob tilida, kichik harfda) va ularning xizmatlari. */
export function saidItems(
  services: CustomerAiService[],
  text: string,
  lang: 'uz' | 'ru',
): { items: string[]; services: CustomerAiService[] } {
  const keys = saidGroups(services, text);
  const list = services.filter((s) => keys.has(groupKey(s)));
  return {
    items: [...new Set(list.map((s) => label(s, lang).item.toLowerCase()))],
    services: list,
  };
}

/**
 * Mijoz AYTGAN xizmat: buyum aytilgan va turi bitta yoki aytilgani aniq bitta.
 * Turi noma'lum bo'lsa — bo'sh: noto'g'ri tur kartaga tushmasin.
 */
export function saidServiceIds(
  services: CustomerAiService[],
  text: string,
): string[] {
  const said = words(text);
  const named = (s: CustomerAiService) =>
    (['uz', 'ru'] as const).some((lang) =>
      words(label(s, lang).variant ?? '')
        .filter((w) => w.length >= 4)
        .some((w) => said.some((x) => x.startsWith(w.slice(0, 5)))),
    );
  return [...saidGroups(services, text)].flatMap((key) => {
    const list = services.filter((s) => groupKey(s) === key);
    const match =
      list.length === 1
        ? list
        : list.filter(
            (s) => named(s) || (VARIANT.test(s.name) && variantSaid(s, text)),
          );
    return match.length === 1 ? [match[0].id] : [];
  });
}

/**
 * Qaysi xizmatlar ro'yxati kerak. Model `priceList` da belgilaydi ('all' yoki
 * xizmat id lari), server tekshiradi: mijoz bitta buyumni aytgan bo'lsa «all»
 * ham shu buyumga torayadi. Belgilamay, narxlarni o'zi sanab yuborsa (haqiqiy
 * model: bolalar ko'rpasini tushirib qoldirgan) — aytilgan buyumning ro'yxati.
 * Bo'sh — ro'yxat kerak emas.
 */
export function priceListServices(
  raw: unknown,
  services: CustomerAiService[],
  question: string,
  opts: { general?: boolean; answer?: string } = {},
): { services: CustomerAiService[]; all: boolean } | null {
  const ids = Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === 'string')
    : [];
  const said = saidGroups(services, question);
  const wantsAll =
    ids.includes('all') || (!ids.length && !!opts.general && !said.size);
  if (wantsAll && (!said.size || GENERAL_RE.test(question)))
    return services.length ? { services, all: true } : null;
  let keys = wantsAll
    ? said
    : new Set(services.filter((s) => ids.includes(s.id)).map(groupKey));
  if (!keys.size && pricesIn(opts.answer ?? '', services).size >= 2)
    keys = said.size ? said : saidGroups(services, opts.answer ?? '');
  const list = services.filter((s) => keys.has(groupKey(s)));
  return list.length ? { services: list, all: false } : null;
}

const SUM = /\d{1,3}(?:[\s\u00a0]\d{3})+/g;
const MEASURE = /o['‘’`ʻ]?lchan|tortilgan|ўлчан|тортилган|замер|измер|взвеш/i;

/** Matnda katalogdagi qaysi narxlar yozilgan («15 000»). */
export function pricesIn(
  text: string,
  services: CustomerAiService[],
): Set<string> {
  const prices = new Set(
    services.flatMap((s) =>
      [s.price, s.onSitePrice, s.expressPrice].map((p) =>
        String(Math.round(Number(p) || 0)),
      ),
    ),
  );
  return new Set(
    (text.match(SUM) ?? [])
      .map((v) => v.replace(/\D/g, ''))
      .filter((v) => prices.has(v)),
  );
}

export const namesCatalogPrice = (
  text: string,
  services: CustomerAiService[],
): boolean => pricesIn(text, services).size > 0;

/** «Narxlarni yubordim», «bizda gilam, ko'rpa … bor» — ro'yxat ostida turibdi. */
const ABOUT_LIST_RE =
  /narx|quyida|ikki xil|нарх|қуйида|куйида|икки хил|цен[аыу]|ниже|два вида/iu;

/** «Sonini yozing, hisoblab beraman» — taklif, ro'yxatdan KEYIN turadi. */
const OFFER_RE =
  /yozing|yozsangiz|yuboring|ayting|aytsangiz|hisoblab|ёзинг|ёзсангиз|ҳисоблаб|хисоблаб|напишите|посчита|скажите/iu;

/**
 * Model matnidan narxlar olib tashlanadi (ro'yxat ostida turadi), savol va
 * «aniq summa o'lchangandan keyin» — ro'yxatdan KEYIN.
 */
export function splitPriceAnswer(
  answer: string,
  services: CustomerAiService[],
  listed: CustomerAiService[],
  all: boolean,
  lang: Lang,
): { lead: string; tail: string } {
  const lead: string[] = [];
  const tail: string[] = [];
  for (const line of answer.split('\n')) {
    if (/^\s*[•\-*]/.test(line)) continue;
    for (const x of line.split(/(?<=[.!?])\s+/)) {
      const t = x.trim();
      if (!t || /:$/.test(t)) continue;
      if (namesCatalogPrice(t, services)) continue;
      if (ABOUT_LIST_RE.test(t) || (all && saidGroups(services, t).size > 1))
        continue;
      (t.endsWith('?') || MEASURE.test(t) || OFFER_RE.test(t)
        ? tail
        : lead
      ).push(t);
    }
  }
  // «Aniq summa o'lchangandan keyin» — ro'yxat ostida BIR marta.
  const measured = tail.filter((t) => MEASURE.test(t));
  for (const t of measured.slice(1)) tail.splice(tail.lastIndexOf(t), 1);
  if (!measured.length && listed.some((s) => s.unitType !== 'piece'))
    tail.unshift(
      pick(
        lang,
        listed.every((s) => s.unitType === 'kg')
          ? 'Aniq summa buyum tortilgandan keyin chiqadi.'
          : 'Aniq summa buyum o‘lchangandan keyin chiqadi.',
        listed.every((s) => s.unitType === 'kg')
          ? 'Итоговая сумма — после взвешивания.'
          : 'Итоговая сумма — после замера.',
      ),
    );
  if (all && !tail.some((t) => t.endsWith('?')))
    tail.push(pick(lang, 'Nimani yuvdirmoqchisiz?', 'Что хотите почистить?'));
  return { lead: lead.join(' '), tail: tail.join(' ') };
}

/** To'liq javob: gap, ro'yxat, savol — kanal shaklida (HTML yoki oddiy matn). */
export function priceAnswerText(
  p: PriceAnswer,
  replyLang: ReplyLang | undefined,
  opts: { html?: boolean; fits?: (text: string) => boolean } = {},
): string {
  const lang: Lang = replyLang === 'ru' ? 'ru' : 'uz';
  const e = opts.html ? escHtml : (s: string) => s;
  const wrap = (list: string) =>
    [e(p.lead), inScript(list, replyLang), e(inScript(p.tail, replyLang))]
      .filter(Boolean)
      .join('\n\n');
  return wrap(
    priceListText(p.services, lang, {
      html: opts.html,
      intro: p.all,
      terms: p.terms,
      fits: opts.fits ? (t) => opts.fits!(wrap(t)) : undefined,
    }),
  );
}
