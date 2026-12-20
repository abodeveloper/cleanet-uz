import { randomUUID } from 'crypto';

/**
 * QO'SHIMCHA ISH — yuvish va qadoqlashdan tashqari ish: gilamni yig'ib olish,
 * chang qoqish, dazmol, ilish. Haydovchi (olib ketishda / yetkazishda) yoki sex
 * (yuvishdan oldin / keyin) bajaradi. Faqat SEX buyurtmasida. `always` — mijoz
 * so'ramasa ham qilinadi va narxi yuvish narxining ICHIDA (`price` doim 0):
 * alohida narx qo'shilsa buyurtma summasi tanlovsiz o'zgarardi.
 *
 * Birlikka (m² / kg) qo'yilgan narx buyumning `unit_price` iga KIRADI —
 * «alohida qator» rejimida ham (`addon-pricing.util.ts`): hisobot, yo'qotish va
 * mobil ilova «o'lchov × birlik narxi» dan hisoblaydi. Rejim faqat qanday
 * KO'RSATILISHI va foiz qaysi summadan olinishini o'zgartiradi.
 * DONASIGA narx (`per: 'piece'`) esa `unit_price` ga kirmaydi — gilam kattalashsa
 * u ham oshib ketardi; qator summasiga `computeItemLineTotal` qo'shadi, SQL da
 * `pieceWorksSql`.
 *
 * Tanlov buyurtmada, XIZMAT bo'yicha: buyumlarni odatda haydovchi keyin
 * yozadi, kelishuv paytida ular hali yo'q.
 */
export const ADDON_LEGS = [
  'pickup',
  'before_wash',
  'after_wash',
  'delivery',
] as const;
/** Qachon va kim: pickup/delivery — haydovchi, before_wash/after_wash — sex. */
export type AddonLeg = (typeof ADDON_LEGS)[number];

export type ServiceAddon = {
  id: string;
  name: string;
  /** Xizmat birligiga qo'shiladigan summa. */
  price: number;
  leg: AddonLeg;
  /** Eski yozuvda yo'q — tanlanadigan. */
  always?: boolean;
  /**
   * Odatda qilinadi: buyurtmada oldindan belgilangan turadi, mijoz xohlamasa
   * olinadi (egasi, 2026-12-20). O'z narxi bor, shuning uchun server uni O'ZI
   * qo'shmaydi — belgi faqat xodim ko'radigan joyda qo'yiladi.
   */
  usual?: boolean;
  /** Narx buyumning DONASIGA; yo'q — xizmat birligiga (m² / kg). */
  per?: 'piece';
  /**
   * Bajargan xodimga. Sexda — xizmat birligiga; haydovchida — DONAGA: olib
   * ketayotganda m² hali o'lchanmagan. O'zgarishi `PayRateChangeService` orqali.
   */
  pay?: number;
};

/** Buyurtmada muzlatilgani — keyin katalog o'zgarsa ham kelishilgani qoladi. */
export type OrderServiceAddon = {
  serviceId: string;
  addonId: string;
  name: string;
  price: string;
  leg: AddonLeg;
  per?: 'piece';
  /**
   * «Odatda» ishi: operator formasi uni HAMMA xizmatda belgilaydi, hali
   * buyum yo'q. Ro'yxatda buyumi chiqmagan qator ko'rsatilmaydi (`shownAddons`).
   */
  usual?: boolean;
};

export const isPiecePriced = (a: { per?: string | null }): boolean =>
  a.per === 'piece';

export const SERVICE_ADDONS_MAX = 8;

export type WorkshopLeg = 'before_wash' | 'after_wash';
export const isWorkshopLeg = (leg: string): leg is WorkshopLeg =>
  leg === 'before_wash' || leg === 'after_wash';

/** Mijoz tanlaydiganlari — doim bajariladigani tanlovga chiqmaydi. */
export const optionalAddons = (
  addons: ServiceAddon[] | null | undefined,
): ServiceAddon[] =>
  (addons ?? [])
    .filter((a) => !a.always)
    // Xodim haqi mijoz tomoniga (so'rov, Kabinet, AI) o'tmasin.
    .map(({ id, name, price, leg, per }) => ({
      id,
      name,
      price,
      leg,
      ...(per ? { per } : {}),
    }));

/** Ishning nomi bo'yicha kaliti: har turda `id` boshqa, xodimga esa ISH biriktiriladi. */
export const workKey = (name: string): string => plain(name);

/**
 * Xodimga beriladigan ruxsat: ish BUYUM TURIGA bog'langan («Dazmol» — pardada).
 * Faqat ish nomi bo'lganda pardani va choyshabni boshqa-boshqa odamga berib
 * bo'lmasdi (egasi, 2026-12-15).
 */
export const workGrant = (categoryKey: string, workName: string): string =>
  `${categoryKey}|${workKey(workName)}`;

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
    const always = row.always === true;
    const price = always ? 0 : Number(row.price);
    const pay = Number(row.pay ?? 0);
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
      always,
      // Faqat sexdagi ish: haydovchi ishi buyum yozilmasidan uning kartasida
      // turadi — faqat gilam beradigan mijozda ham «Ilish» chiqardi.
      ...(!always && row.usual === true && isWorkshopLeg(row.leg as AddonLeg)
        ? { usual: true }
        : {}),
      ...(!always && row.per === 'piece' ? { per: 'piece' as const } : {}),
      pay: Number.isFinite(pay) && pay > 0 ? Math.round(pay * 100) / 100 : 0,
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
  const key = (v: string) =>
    v
      .toLowerCase()
      .replace(/['‘’`ʻʼ]/g, '')
      .trim();
  return next.map((a) => {
    const same =
      own?.find((o) => o.id === a.id) ??
      own?.find((o) => key(o.name) === key(a.name));
    return { ...a, id: same?.id ?? a.id };
  });
}

/**
 * Bor ishning haqi bu yerda O'ZGARMAYDI — eski haq qoladi, farqi alohida
 * qaytadi va tarif yo'lidan o'tadi (qachondan + xodimga xabar). Yangi ishning
 * haqi darhol: uni hali hech kim qilmagan.
 */
export function splitAddonPay(
  next: ServiceAddon[],
  own: ServiceAddon[] | null | undefined,
): { addons: ServiceAddon[]; changes: { addonId: string; pay: number }[] } {
  const changes: { addonId: string; pay: number }[] = [];
  const addons = next.map((a) => {
    const before = own?.find((o) => o.id === a.id);
    if (!before) return a;
    const pay = before.pay ?? 0;
    if (pay !== (a.pay ?? 0)) changes.push({ addonId: a.id, pay: a.pay ?? 0 });
    return { ...a, pay };
  });
  return { addons, changes };
}

export const withAddonPay = (
  addons: ServiceAddon[] | null | undefined,
  pay: Record<string, number>,
): ServiceAddon[] =>
  (addons ?? []).map((a) =>
    pay[a.id] == null ? a : { ...a, pay: Number(pay[a.id]) || 0 },
  );

/**
 * Buyumning tanlangan qo'shimchalari: o'ziniki (`order_items.addons`) yoki —
 * NULL bo'lsa — buyurtma kelishuvidan shu xizmatniki. Buyumga yozilmagan eski
 * buyurtmalar shu yo'l bilan o'zgarmay ishlaydi.
 */
export function itemAddonsOf(
  item: { serviceId?: string | null; addons?: OrderServiceAddon[] | null },
  orderAddons: OrderServiceAddon[] | null | undefined,
): OrderServiceAddon[] {
  if (item.addons != null) return item.addons;
  return (orderAddons ?? []).filter((a) => a.serviceId === item.serviceId);
}

/**
 * Tarix uchun: o'z ishi bor buyumlar — «2-1: Yig'ib olish, Solib berish; 2-2: —».
 * Kelishuvga ergashadiganlar (NULL) yozilmaydi — ular buyurtma tarixida bor.
 */
export function itemAddonsText(
  items: { shortId: string; addons?: OrderServiceAddon[] | null }[],
): string {
  return items
    .filter((i) => i.addons != null)
    .sort((a, b) =>
      a.shortId.localeCompare(b.shortId, undefined, { numeric: true }),
    )
    .map(
      (i) => `${i.shortId}: ${i.addons!.map((a) => a.name).join(', ') || '—'}`,
    )
    .join('; ');
}

/** Narx tarkibi uchun: buyumning pullik ishlari («15 000 yuvish + 1 000 yig'ib olish»). */
export const itemPaidWorks = (
  item: { serviceId?: string | null; addons?: OrderServiceAddon[] | null },
  orderAddons: OrderServiceAddon[] | null | undefined,
): { name: string; price: number; per?: 'piece' }[] =>
  itemAddonsOf(item, orderAddons)
    .filter((a) => Number(a.price) > 0)
    .map((a) => ({
      name: a.name,
      price: Number(a.price),
      ...(isPiecePriced(a) ? { per: 'piece' as const } : {}),
    }));

const unitSum = (addons: OrderServiceAddon[]): number =>
  addons
    .filter((a) => !isPiecePriced(a))
    .reduce((sum, a) => sum + (Number(a.price) || 0), 0);

/** Buyumning o'z qo'shimchalari birlik narxiga qancha qo'shadi (donasigasi kirmaydi). */
export const ownAddonsTotal = (addons: OrderServiceAddon[]): number =>
  unitSum(addons);

/** Buyumning donasiga narxlangan ishlari jami — bitta dona uchun. */
export const itemPieceTotal = (
  item: { serviceId?: string | null; addons?: OrderServiceAddon[] | null },
  orderAddons: OrderServiceAddon[] | null | undefined,
): number =>
  itemAddonsOf(item, orderAddons)
    .filter(isPiecePriced)
    .reduce((sum, a) => sum + (Number(a.price) || 0), 0);

/**
 * `computeItemLineTotal` dagi donasiga qismning SQL dagi juftligi: qator
 * summasini `o'lchov × unit_price` deb yig'adigan hisobotlar shuni qo'shadi.
 */
export function pieceWorksSql(item = 'i', order = 'o', service = 's'): string {
  const list = `(CASE WHEN ${item}.addons IS NOT NULL AND jsonb_typeof(${item}.addons) = 'array'
      THEN ${item}.addons ELSE ${order}.service_addons END)`;
  return `(CASE
    WHEN ${service}.unit_type IN ('sq_meter','kg') AND COALESCE(${item}.area, 0) <= 0 THEN 0
    ELSE COALESCE((SELECT SUM(CAST(pw->>'price' AS DECIMAL))
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(${list}) = 'array' THEN ${list} ELSE '[]' END) pw
       WHERE pw->>'per' = 'piece'
         AND pw->>'serviceId' = CAST(${item}.service_id AS TEXT)), 0)
      * (CASE WHEN ${service}.unit_type = 'piece' THEN ${item}.quantity ELSE 1 END)
  END)`;
}

/**
 * Kelishilgan (xizmat) narxiga tuzatish: o'z ishi bor buyumda xizmatning
 * umumiy ishi o'rniga buyumniki. `null` — buyum kelishuvga ergashadi. Ekranlar
 * shuni kelishilgan narxga qo'shadi (`resolveEffectiveUnitPrice`): narx
 * buyumga yozilmaydi, aks holda shartli chegirma («50 m² dan») hajm tushgandan
 * keyin ham buyumda qolib ketardi.
 */
export function itemAddonShift(
  item: { serviceId?: string | null; addons?: OrderServiceAddon[] | null },
  orderAddons: OrderServiceAddon[] | null | undefined,
): number | null {
  if (item.addons == null) return null;
  return (
    ownAddonsTotal(item.addons) - addonsUnitTotal(orderAddons, item.serviceId)
  );
}

/** Shu xizmatning birlik narxiga qo'shiladigan jami. */
export function addonsUnitTotal(
  addons: OrderServiceAddon[] | null | undefined,
  serviceId: string | null | undefined,
): number {
  if (!addons?.length || !serviceId) return 0;
  return unitSum(addons.filter((a) => a.serviceId === serviceId));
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
      ?.addons?.find((a) => a.id === w.addonId && !a.always);
    if (kept) out.set(key, kept);
    else if (fresh)
      out.set(key, {
        serviceId: w.serviceId,
        addonId: fresh.id,
        name: fresh.name,
        price: fresh.price.toFixed(2),
        leg: fresh.leg,
        ...(isPiecePriced(fresh) ? { per: 'piece' as const } : {}),
        ...(fresh.usual ? { usual: true } : {}),
      });
    else unknown = true;
  }
  return { addons: out.size ? [...out.values()] : null, unknown };
}

/**
 * Ko'rsatiladiganlari: oldindan belgilangan ish faqat buyumi bor
 * bo'lsa. Aks holda faqat gilam bergan mijozning buyurtmasida «Dazmol» turardi.
 */
export const shownAddons = (
  addons: OrderServiceAddon[] | null | undefined,
  items: { serviceId?: string | null }[] | null | undefined,
): OrderServiceAddon[] =>
  (addons ?? []).filter(
    (a) => !a.usual || items?.some((i) => i.serviceId === a.serviceId),
  );

/** Tayyor nomlar tarjimasi — rahbar o'zi yozgan nom o'zbekcha qoladi. */
const ADDON_DICTIONARY: Record<string, { ru: string; en: string }> = {
  'yigib olish': { ru: 'Соберём сами', en: 'We collect it' },
  'solib berish': { ru: 'Постелим на место', en: 'We lay it back' },
  ilish: { ru: 'Повесим', en: 'We hang it' },
  dazmol: { ru: 'Глажка', en: 'Ironing' },
  'chang qoqish': { ru: 'Выбивание пыли', en: 'Dust removal' },
};

export function localizedAddonName(
  name: string,
  lang: 'uz' | 'ru' | 'en',
): string {
  if (lang === 'uz') return name;
  const key = name
    .toLowerCase()
    .replace(/['‘’`ʻʼ]/g, '')
    .trim();
  return ADDON_DICTIONARY[key]?.[lang] ?? name;
}

const plain = (v: string) =>
  v
    .toLowerCase()
    .replace(/['‘’`ʻʼ´]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Tayyor nomlarning mijoz tilidagi ko'rinishlari (kirill va rus ham). */
const ADDON_WORDS: Record<string, RegExp> = {
  'yigib olish': /yigib|yigisht|йиғиб|йигиб|йиғишт|собер|собра|сверн|скрут/,
  'solib berish':
    /solib|joyiga\s+sol|tosha[bp]\s+ber|солиб|жойига\s+сол|постел|расстел|разлож/,
  ilish: /\bili[bsn]|osi[bs]|\bосиб|\bилиб|повес/,
  dazmol: /dazmol|utyug|uttik|дазмол|утюг|глад|глаж/,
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
  const addons = optionalAddons(available).filter((a) =>
    picks?.some((p) => p.serviceId === serviceId && p.addonId === a.id),
  );
  return addons.length
    ? { addons, detail: addons.map((a) => a.name).join(' · ') }
    : {};
}
