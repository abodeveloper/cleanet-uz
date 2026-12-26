import { foldText } from '../ai-assistant/actions/action-text.util';
import { localizedService } from '../../common/settings/service-catalog';
import type {
  CustomerAiEstimate,
  CustomerAiService,
} from './customer-bot-ai-rules';

/**
 * Bitta buyumning katalogdagi TURLARI: «Gilam yuvish (Oddiy)», «… (Jun)».
 * Mijoz turini aytmasa AI yo savolga tiralib qolardi («3x4 qancha?» — summa
 * yo'q), yo «Oddiy» ni o'zi tanlab, narxini aniqdek aytardi (jonli sinov,
 * 2026-12-25). Endi server har tur bo'yicha summani o'zi yozadi.
 */
const VARIANT = /^(.*?)\s*\(([^()]+)\)\s*$/;
const ROWS_MAX = 6;

const baseOf = (name: string) =>
  foldText((VARIANT.exec(name)?.[1] ?? name).trim());
const variantOf = (name: string) => VARIANT.exec(name)?.[2]?.trim() ?? null;

export function variantsOf(
  service: CustomerAiService,
  services: CustomerAiService[],
): CustomerAiService[] {
  if (!variantOf(service.name)) return [];
  const base = baseOf(service.name);
  return services.filter(
    (s) =>
      s.unitType === service.unitType &&
      variantOf(s.name) &&
      baseOf(s.name) === base,
  );
}

/** Ruscha yozgan mijoz turini o'z tilida aytadi, katalog esa o'zbekcha. */
const RU_VARIANT: Array<[RegExp, RegExp]> = [
  [/обычн|прост(ой|ая)/, /oddiy/],
  [/шерст/, /jun/],
  [/ш[её]лк/, /ipak/],
  [/палас/, /palos/],
  [/ворс|пушист/, /tukli|qalin/],
  [/толст|плотн/, /qalin/],
  [/тонк/, /yupqa/],
  [/прям/, /to.?g.?ri/],
  [/углов/, /burchak/],
  [/детск/, /bolalar/],
];

const words = (text: string) => foldText(text).split(/[^\p{L}\d]+/u);

/**
 * Og'zaki va ruscha nomlar → katalogdagi so'z. «odeyal 1 ta, Sergeli, indinga»
 * degan mijozda buyum topilmay, buyurtma jimgina yo'qolgan (haqiqiy model,
 * 2026-12-26). Birinchi mos kelgani olinadi: adyol yo'q joyda — ko'rpa.
 */
const ITEM_SYNONYMS: Array<[RegExp, string[]]> = [
  [/^(odeyal|adeyal|odial|adyal|odeal)/, ['adyol', 'korpa']],
  [/^(shtor|gardin)/, ['parda']],
  [/^(kovyor|kover|kovr|kilim)/, ['gilam']],
  [/^(palas|palos)/, ['palos', 'gilam']],
  [/^(podushk)/, ['yostiq']],
  [/^(sofa)/, ['divan']],
];

/** Mijoz so'zlari + katalogdagi nomlari («shtor» → «shtor, parda»). */
export function itemWords(
  text: string,
  services: Pick<CustomerAiService, 'name'>[],
): string[] {
  const said = words(text);
  const firsts = services.map((s) => words(s.name)[0] ?? '');
  const more = said.flatMap((w) => {
    const names = ITEM_SYNONYMS.find(([re]) => re.test(w))?.[1] ?? [];
    const hit = names.find((n) => firsts.some((f) => f.startsWith(n)));
    return hit ? [firsts.find((f) => f.startsWith(hit))!] : [];
  });
  return [...said, ...more];
}

/** «tuki baland», «uzun tukli» — katalogda «Qalin tukli». */
const PILE_RE = /\btuk\w*\s+(baland|uzun|qalin)|\b(baland|uzun)\s+tuk|\bpatli/;

/** Mijoz aynan shu turni aytganmi («oddiy», «jun gilam», «шерстяной»). */
export function variantSaid(service: CustomerAiService, text: string): boolean {
  const variant = variantOf(service.name);
  if (!variant) return true;
  const said = words(text);
  const low = text.toLowerCase();
  const name = foldText(variant);
  return (
    words(variant)
      .filter((w) => w.length >= 3)
      .some((w) => said.some((x) => x.startsWith(w.slice(0, 4)))) ||
    RU_VARIANT.some(([ru, uz]) => uz.test(name) && ru.test(low)) ||
    (/tukli/.test(name) && PILE_RE.test(foldText(text)))
  );
}

/** Tanlangan tur mijoz so'zida yo'q va boshqa turlari ham bor — taxmin. */
export function isGuessedVariant(
  service: CustomerAiService,
  services: CustomerAiService[],
  customerText: string,
): boolean {
  return (
    variantsOf(service, services).length >= 2 &&
    !variantSaid(service, customerText)
  );
}

/**
 * Model xizmatni tanlamagan («none»), lekin mijoz bitta buyumni (m² yoki kg)
 * aytgan — shu buyumning birinchi turi (hisob baribir har tur bo'yicha chiqadi).
 */
export function mentionedService(
  services: CustomerAiService[],
  customerText: string,
  unit: 'sq_meter' | 'kg' | 'piece',
): CustomerAiService | null {
  const said = itemWords(customerText, services);
  const named = services.filter((s) => {
    const first = words(s.name)[0] ?? '';
    return (
      first.length >= 4 && said.some((w) => w.startsWith(first.slice(0, 5)))
    );
  });
  const hits = named.filter((s) => s.unitType === unit);
  // Donada son qaysi buyumniki ekani noaniq bo'lsa («2 ta gilam va divan») — yo'q.
  if (unit === 'piece' && hits.length !== named.length) return null;
  return new Set(hits.map((s) => baseOf(s.name))).size === 1 ? hits[0] : null;
}

/**
 * Model o'lchamlarni to'ldirmagan bo'lsa — matnning o'zidan. Soni noaniq
 * bo'lsa («ikkitasi 3x4») hisoblanmaydi: noto'g'ri summadan ko'ra savol yaxshi.
 */
export function sizesFromText(
  text: string,
): Array<{ widthM: number; lengthM: number; count: number }> | null {
  const rows = [
    ...text.matchAll(
      /(\d+(?:[.,]\d+)?)\s*(?:[x×хX*]|ga)\s*(\d+(?:[.,]\d+)?)/gi,
    ),
  ].map((m) => ({
    widthM: Number(m[1].replace(',', '.')),
    lengthM: Number(m[2].replace(',', '.')),
    count: 1,
  }));
  if (!rows.length) return null;
  if (
    /(?<!\p{L})(ikki|uch|tort|besh|olti)(ta|tasi)|(?<!\p{L})(две|два|три|четыре|пять|оба|обе)(?!\p{L})/u.test(
      foldText(text) + ' ' + text.toLowerCase(),
    )
  )
    return null;
  const counts = [...foldText(text).matchAll(/(\d+)\s*(?:ta|dona)(?!\p{L})/gu)];
  if (!counts.length) return rows;
  const n = Number(counts[0][1]);
  if (counts.length > 1) return null;
  if (n === rows.length) return rows;
  return rows.length === 1 && n >= 1 && n <= 50
    ? [{ ...rows[0], count: n }]
    : null;
}

/**
 * Yakuniy summa qachon — birlikka qarab: divan yoki ko'rpa donasiga
 * narxlanadi, uni «o'lchangandan keyin» deyish mijozni chalkashtirardi.
 */
export function finalSumNote(unitType: string, locale: 'uz' | 'ru'): string {
  const ru = locale === 'ru';
  if (unitType === 'piece')
    return ru
      ? 'Итоговая сумма — после осмотра изделия.'
      : 'Yakuniy summa buyum ko‘rilgandan keyin tasdiqlanadi.';
  if (unitType === 'kg')
    return ru
      ? 'Итоговая сумма — после взвешивания.'
      : 'Yakuniy summa buyum tortilgandan keyin aniqlanadi.';
  return ru
    ? 'Итоговая сумма — после замера изделия.'
    : 'Yakuniy summa buyum o‘lchangandan keyin aniqlanadi.';
}

/** Xizmat nomi javob tilida: ruscha javobda «Gilam yuvish (Oddiy)» turardi. */
export function estimateNameIn(
  e: Pick<CustomerAiEstimate, 'serviceId' | 'serviceName'>,
  services: CustomerAiService[],
  locale: 'uz' | 'ru',
): string {
  const s = services.find((x) => x.id === e.serviceId);
  if (locale !== 'ru' || !s) return e.serviceName;
  const t = localizedService(s, 'ru');
  const name = t.variantName
    ? `${t.baseItemName} (${t.variantName.toLowerCase()})`
    : t.baseItemName;
  return e.serviceName
    .replace(s.name, name)
    .replace('(tezkor)', '(срочно)')
    .replace('(standart narxda)', '(по стандартной цене)');
}

/** Har tur bo'yicha jami — arzonidan qimmatiga; matn serverniki. */
export function estimateOptionsText(
  e: CustomerAiEstimate,
  service: CustomerAiService,
  services: CustomerAiService[],
  o: {
    locale: 'uz' | 'ru';
    /** «3 × 4 = 12 m²» — hisobning narxsiz qismi. */
    area: string;
    express: boolean;
    money: (n: number) => string;
    /** Modelning o'zi «o'lchangandan keyin» degan bo'lsa takrorlanmaydi. */
    note: boolean;
  },
): string | null {
  const group = variantsOf(service, services);
  // Tezkor narx hamma turda kiritilgan bo'lsagina; aks holda standart — nomi bilan.
  const express = o.express && group.every((s) => s.expressPrice != null);
  const ru = o.locale === 'ru';
  const rows = group
    .map((s) => ({
      name: (ru && localizedService(s, 'ru').variantName) || variantOf(s.name)!,
      total: Math.round(
        e.quantity *
          (express
            ? s.expressPrice!
            : s.workshop
              ? s.price
              : (s.onSitePrice ?? 0)),
      ),
    }))
    .filter((r) => r.total > 0)
    .sort((a, b) => a.total - b.total)
    .slice(0, ROWS_MAX);
  if (rows.length < 2) return null;
  const som = ru ? 'сум' : 'so‘m';
  const base = ru
    ? localizedService(service, 'ru').baseItemName
    : (VARIANT.exec(service.name)?.[1]?.trim() ?? service.name);
  const tariff = express
    ? ru
      ? ', срочно'
      : ', tezkor'
    : o.express
      ? ru
        ? ' (по стандартной цене)'
        : ' (standart narxda)'
      : '';
  return [
    ru
      ? `${base}${tariff}, ${o.area} — примерно, в зависимости от вида:`
      : `${base}${tariff}, ${o.area} — turiga qarab taxminan:`,
    ...rows.map((r) => `• ${r.name} — ${o.money(r.total)} ${som}`),
    ...(o.note ? [finalSumNote(service.unitType, o.locale)] : []),
  ].join('\n');
}

/** Mijoz katalogdagi biror buyumni nomi bilan aytganmi («gilam», «ko'rpa»). */
export function mentionsItem(
  services: CustomerAiService[],
  customerText: string,
): boolean {
  const said = itemWords(customerText, services);
  return services.some((s) => {
    const first = words(s.name)[0] ?? '';
    return (
      first.length >= 4 && said.some((w) => w.startsWith(first.slice(0, 5)))
    );
  });
}

const SUM = /\d{1,3}(?:[\s\u00a0]\d{3})+/g;

/**
 * Ostida har tur bo'yicha JAMI summa turadi — model sanagan 1 m² narxlari
 * ortiqcha: mijoz ikki ro'yxatni ketma-ket o'qirdi (jonli sinov, 2026-12-25).
 * Prompt buni so'raydi, lekin model har doim ham bajarmaydi.
 */
export function withoutPriceList(answer: string): string {
  const kept = answer
    .split('\n')
    .filter((line) => !(/^\s*[•\-*]/.test(line) && line.match(SUM)))
    .map((line) =>
      line
        .split(/(?<=[.!?])\s+/)
        .filter((x) => (x.match(SUM) ?? []).length < 2)
        .join(' '),
    )
    // Ro'yxatning sarlavhasi («Narxlar:») yolg'iz qolmasin.
    .filter((line) => line.trim() && !/:\s*$/.test(line))
    .join('\n')
    .trim();
  return kept || answer;
}
