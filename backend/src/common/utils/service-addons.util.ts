import { randomUUID } from 'crypto';

/**
 * QO'SHIMCHA XIZMAT — mijoz uyida bajariladigan alohida haqli ish: gilamni
 * yig'ib olish, qaytarganda solib berish. Faqat SEX buyurtmasida (joyida
 * yuvishda gilam ko'chmaydi).
 *
 * Narx birlikka (m² / dona / kg) qo'shiladi va buyumning `unit_price` iga
 * KIRADI — alohida pul qatori emas: hisobot, yo'qotish, ish haqi, chek va
 * mobil ilova hammasi «o'lchov × birlik narxi» dan hisoblaydi, ikkinchi qator
 * ularning har birida unutilishi mumkin edi.
 *
 * Tanlov buyurtmada, XIZMAT bo'yicha: buyumlarni odatda haydovchi keyin
 * yozadi, kelishuv paytida ular hali yo'q.
 */
export const ADDON_LEGS = ['pickup', 'delivery'] as const;
/** Kim bajaradi: olib ketayotgan yoki yetkazayotgan haydovchi — kartasida chiqadi. */
export type AddonLeg = (typeof ADDON_LEGS)[number];

export type ServiceAddon = {
  id: string;
  name: string;
  /** Xizmat birligiga qo'shiladigan summa. */
  price: number;
  leg: AddonLeg;
};

/** Buyurtmada muzlatilgani — keyin katalog o'zgarsa ham kelishilgani qoladi. */
export type OrderServiceAddon = {
  serviceId: string;
  addonId: string;
  name: string;
  price: string;
  leg: AddonLeg;
};

export const SERVICE_ADDONS_MAX = 5;

/** Rahbar yuborgan ro'yxat: nomsiz va manfiy narxli qator tashlanadi. */
export function sanitizeServiceAddons(raw: unknown): ServiceAddon[] {
  if (!Array.isArray(raw)) return [];
  const out: ServiceAddon[] = [];
  const seen = new Set<string>();
  for (const row of raw as Record<string, unknown>[]) {
    if (!row || typeof row !== 'object') continue;
    const name =
      typeof row.name === 'string'
        ? row.name.replace(/\s+/g, ' ').trim().slice(0, 60)
        : '';
    const price = Number(row.price);
    if (!name || !Number.isFinite(price) || price < 0) continue;
    if (!ADDON_LEGS.includes(row.leg as AddonLeg)) continue;
    const id =
      typeof row.id === 'string' && /^[0-9a-f-]{36}$/i.test(row.id)
        ? row.id
        : randomUUID();
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name,
      price: Math.round(price * 100) / 100,
      leg: row.leg as AddonLeg,
    });
    if (out.length === SERVICE_ADDONS_MAX) break;
  }
  return out;
}

/**
 * Kategoriya qo'shimchalari shu turga: nomi va narxi umumiy, `id` esa turning
 * O'ZINIKI qoladi (oldingi qatorga id yoki nom bo'yicha) — ochiq so'rov va
 * buyurtmalar eski id ga qaraydi.
 */
export function applyCategoryAddons(
  next: ServiceAddon[],
  own: ServiceAddon[] | null | undefined,
): ServiceAddon[] {
  const key = (v: string) => v.toLowerCase().replace(/['‘’`ʻʼ]/g, '').trim();
  return next.map((a) => {
    const same =
      own?.find((o) => o.id === a.id) ??
      own?.find((o) => key(o.name) === key(a.name));
    return { ...a, id: same?.id ?? a.id };
  });
}

/** Shu xizmatning birlik narxiga qo'shiladigan jami. */
export function addonsUnitTotal(
  addons: OrderServiceAddon[] | null | undefined,
  serviceId: string | null | undefined,
): number {
  if (!addons?.length || !serviceId) return 0;
  return addons
    .filter((a) => a.serviceId === serviceId)
    .reduce((sum, a) => sum + (Number(a.price) || 0), 0);
}

/**
 * Tanlov → muzlatilgan qatorlar. Nom va narx SERVERDAN; `frozen` da bori
 * o'zgarmaydi — tahrirda boshqa qo'shimcha belgilansa, oldin kelishilganining
 * narxi yangi katalogga sakramasin. Topilmagan qo'shimcha — `unknown`.
 */
export function freezeOrderAddons(
  wanted: { serviceId: string; addonId: string }[],
  services: { id: string; addons?: ServiceAddon[] | null }[],
  frozen: OrderServiceAddon[] | null = null,
): { addons: OrderServiceAddon[] | null; unknown: boolean } {
  const out = new Map<string, OrderServiceAddon>();
  let unknown = false;
  for (const w of wanted) {
    const key = `${w.serviceId}:${w.addonId}`;
    const kept = frozen?.find(
      (a) => a.serviceId === w.serviceId && a.addonId === w.addonId,
    );
    const fresh = services
      .find((s) => s.id === w.serviceId)
      ?.addons?.find((a) => a.id === w.addonId);
    if (kept) out.set(key, kept);
    else if (fresh)
      out.set(key, {
        serviceId: w.serviceId,
        addonId: fresh.id,
        name: fresh.name,
        price: fresh.price.toFixed(2),
        leg: fresh.leg,
      });
    else unknown = true;
  }
  return { addons: out.size ? [...out.values()] : null, unknown };
}

/** Tayyor nomlar tarjimasi — rahbar o'zi yozgan nom o'zbekcha qoladi. */
const ADDON_DICTIONARY: Record<string, { ru: string; en: string }> = {
  'yigib olish': { ru: 'Соберём сами', en: 'We collect it' },
  'solib berish': { ru: 'Постелим на место', en: 'We lay it back' },
};

export function localizedAddonName(
  name: string,
  lang: 'uz' | 'ru' | 'en',
): string {
  if (lang === 'uz') return name;
  const key = name.toLowerCase().replace(/['‘’`ʻʼ]/g, '').trim();
  return ADDON_DICTIONARY[key]?.[lang] ?? name;
}

const plain = (v: string) =>
  v.toLowerCase().replace(/['‘’`ʻʼ´]/g, '').replace(/\s+/g, ' ').trim();

/** Tayyor nomlarning mijoz tilidagi ko'rinishlari (kirill va rus ham). */
const ADDON_WORDS: Record<string, RegExp> = {
  'yigib olish': /yigib|yigisht|йиғиб|йигиб|йиғишт|собер|собра|сверн|скрут/,
  'solib berish': /solib|joyiga\s+sol|tosha[bp]\s+ber|солиб|жойига\s+сол|постел|расстел|разлож/,
};

/**
 * Mijoz shu qo'shimchani O'ZI tilga olganmi. Qo'shimcha — pul: model
 * taxminiga ishonilmaydi (tezkor bilan bir qoida). Boshqa nomda birinchi
 * so'zning o'zagi qidiriladi.
 */
export function mentionsAddon(name: string, text: string): boolean {
  const key = plain(name);
  const said = plain(text);
  const known = ADDON_WORDS[key];
  if (known) return known.test(said);
  const word = key.split(' ')[0] ?? '';
  return word.length >= 4 && said.includes(word.slice(0, 5));
}

export const sameAddonName = (a: string, b: string) => plain(a) === plain(b);

/** So'rovdagi xizmat qatoriga: tanlangan qo'shimchalar va operator o'qiydigan matn. */
export function requestAddonFields(
  serviceId: string,
  available: ServiceAddon[] | null | undefined,
  picks: { serviceId: string; addonId: string }[] | null | undefined,
): { addons?: ServiceAddon[]; detail?: string } {
  const addons = (available ?? []).filter((a) =>
    picks?.some((p) => p.serviceId === serviceId && p.addonId === a.id),
  );
  return addons.length
    ? { addons, detail: addons.map((a) => a.name).join(' · ') }
    : {};
}
