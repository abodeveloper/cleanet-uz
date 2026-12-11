import {
  OrderDiscountType,
  OrderFulfillmentMode,
  OrderType,
  ServiceUnitType,
} from '../enums';
import {
  discountBaseOf,
  isSeparateAddons,
  staffPercentSkipsWorks,
  type AddonPricing,
} from './addon-pricing.util';
import {
  addonsUnitTotal,
  isPiecePriced,
  itemAddonsOf,
  itemPieceTotal,
  ownAddonsTotal,
  type OrderServiceAddon,
} from './service-addons.util';

export interface ServicePriceOverride {
  serviceId: string;
  unitPrice: string;
}

export interface PricedItemInput {
  unitPrice?: string | null;
  area?: string | null;
  quantity?: number | null;
  /** O'z qo'shimchalari; NULL/yo'q — buyurtma kelishuviga ergashadi. */
  addons?: OrderServiceAddon[] | null;
}

export interface PricedServiceInput {
  pricePerUnit: string;
  /** Joyida yuvish narxi; bo'sh = sex narxi bilan bir xil. */
  onSitePricePerUnit?: string | null;
  /** Tezkor (sexda) narxi; bo'sh = standart narx bilan bir xil. */
  expressPricePerUnit?: string | null;
  unitType: ServiceUnitType;
}

type CatalogPriceFields = Pick<
  PricedServiceInput,
  'pricePerUnit' | 'onSitePricePerUnit' | 'expressPricePerUnit'
> & { id?: string };

/**
 * Narx qaysi buyurtma uchun: bajarish turi YOKI buyurtmaning o'zi (bajarish
 * turi + standart/tezkor). Buyurtma bor joyda `order` ning o'zi beriladi —
 * aks holda tezkor buyurtma jimgina standart narxda baholanardi.
 */
export type CatalogPriceMode =
  | OrderFulfillmentMode
  | {
      fulfillmentMode?: OrderFulfillmentMode | null;
      orderType?: OrderType | null;
      /** Buyurtmada kelishilgan qo'shimchalar — sexda birlik narxiga qo'shiladi. */
      serviceAddons?: OrderServiceAddon[] | null;
    }
  | null
  | undefined;

const filled = (v: string | null | undefined): v is string =>
  v != null && v !== '';

/**
 * Katalog narxi buyurtmaga qarab: joyida yuvishda `onSitePricePerUnit`,
 * sexdagi TEZKOR buyurtmada `expressPricePerUnit` (berilgan bo'lsa), aks
 * holda asosiy narx. Katalogdan narx o'qiydigan har joy SHU funksiyani
 * chaqirsin — aks holda joyida yoki tezkor buyurtma jimgina sex standart
 * narxida baholanardi. Joyida yuvishda tur yo'q — tezkor narx qo'llanmaydi.
 */
export function catalogUnitPrice(
  service: CatalogPriceFields,
  mode: CatalogPriceMode,
): number {
  const fulfillmentMode =
    typeof mode === 'object' ? mode?.fulfillmentMode : mode;
  const orderType = typeof mode === 'object' ? mode?.orderType : null;
  if (fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
    return Number(
      filled(service.onSitePricePerUnit)
        ? service.onSitePricePerUnit
        : service.pricePerUnit,
    );
  }
  const addons =
    typeof mode === 'object'
      ? addonsUnitTotal(mode?.serviceAddons, service.id)
      : 0;
  if (orderType === OrderType.EXPRESS && filled(service.expressPricePerUnit)) {
    return Number(service.expressPricePerUnit) + addons;
  }
  return Number(service.pricePerUnit) + addons;
}

/**
 * Sexdagi TEZKOR narx — faqat standartdan farq qilsa, aks holda `null`.
 * Mijozga tezkor shu narx bilan taklif qilinadi: narxi kiritilmagan xizmatda
 * tanlov chiqsa, tezkor standart narxda va'da qilingan bo'lardi.
 */
export function expressUnitPrice(service: CatalogPriceFields): number | null {
  const fulfillmentMode = OrderFulfillmentMode.WORKSHOP;
  const standard = catalogUnitPrice(service, fulfillmentMode);
  const express = catalogUnitPrice(service, {
    fulfillmentMode,
    orderType: OrderType.EXPRESS,
  });
  return standard > 0 && express > 0 && express !== standard ? express : null;
}

export interface OrderDiscountInput {
  discountType?: OrderDiscountType;
  discountPercent?: string | number | null;
  discountValue?: string | number | null;
}

export function resolveOrderDiscountInputs(order: OrderDiscountInput): {
  percent: number;
  amount: number;
} {
  const percent = Number(order.discountPercent ?? 0) || 0;

  if (percent === 0 && order.discountType === OrderDiscountType.PERCENT) {
    return {
      percent: Number(order.discountValue ?? 0) || 0,
      amount: 0,
    };
  }

  if (percent === 0 && order.discountType === OrderDiscountType.AMOUNT) {
    return {
      percent: 0,
      amount: Number(order.discountValue ?? 0) || 0,
    };
  }

  return {
    percent,
    amount: Number(order.discountValue ?? 0) || 0,
  };
}

/**
 * `percentBase` — foiz olinadigan summa (`discountBaseOf`): ishlar alohida
 * hisoblanganda foiz faqat yuvishdan, so'mdagi chegirma esa doim jamidan.
 */
export function computeOrderDiscountBreakdown(
  subtotal: number,
  percent: number,
  amount: number,
  percentBase = subtotal,
) {
  const percentDeduction = percent > 0 ? percentBase * (percent / 100) : 0;
  const afterPercent = subtotal - percentDeduction;
  const amountDeduction = amount > 0 ? Math.min(amount, afterPercent) : 0;
  const total = Math.max(0, afterPercent - amountDeduction);

  return { total, percentDeduction, amountDeduction };
}

export function resolveAgreedUnitPrice(
  serviceId: string | undefined,
  overrides?: ServicePriceOverride[] | null,
): number | null {
  if (!serviceId || !overrides?.length) return null;
  const override = overrides.find((o) => o.serviceId === serviceId);
  if (!override?.unitPrice) return null;
  const price = Number(override.unitPrice);
  return Number.isFinite(price) ? price : null;
}

/**
 * API javobidagi katalog narxi maydoni — buyurtma rejimi bo'yicha HAL
 * QILINGAN. Mijoz xom `pricePerUnit` ni olib o'zi tanlasa, har ekranda
 * rejimni unutish xavfi bor edi.
 */
export function catalogUnitPriceField(
  service: CatalogPriceFields | null | undefined,
  mode: CatalogPriceMode,
): string | null {
  if (!service) return null;
  return catalogUnitPrice(service, mode).toFixed(2);
}

export function resolveItemUnitPrice(
  item: PricedItemInput,
  service: PricedServiceInput,
  overrides: ServicePriceOverride[] | null | undefined,
  serviceId: string | undefined,
  mode: CatalogPriceMode,
): number {
  // Xizmat-narx override'i (admin buyurtmaga qo'llagan chegirma) buyum narxidan
  // ustun turadi — aks holda buyum narxi allaqachon o'rnatilgan bo'lsa (yetkazish
  // bosqichida) chegirma e'tiborsiz qolardi.
  // O'z qo'shimchasi bor buyum: kelishilgan va katalog narxida xizmatning
  // umumiy qo'shimchasi o'rniga buyumniki turadi (ikki gilamdan biri «yig'ib
  // olish» bilan). Muzlatilgan narxda u allaqachon bor.
  const shift =
    item.addons != null && serviceId
      ? ownAddonsTotal(item.addons) -
        addonsUnitTotal(
          typeof mode === 'object' ? mode?.serviceAddons : null,
          serviceId,
        )
      : 0;
  if (overrides?.length && serviceId) {
    const override = overrides.find((o) => o.serviceId === serviceId);
    if (override?.unitPrice) {
      return Number(override.unitPrice) + shift;
    }
  }
  if (item.unitPrice != null && item.unitPrice !== '') {
    return Number(item.unitPrice);
  }
  return catalogUnitPrice(service, mode) + shift;
}

export function computeItemLineTotal(
  item: PricedItemInput,
  service: PricedServiceInput,
  overrides: ServicePriceOverride[] | null | undefined,
  serviceId: string | undefined,
  mode: CatalogPriceMode,
): number {
  const unitPrice = resolveItemUnitPrice(
    item,
    service,
    overrides,
    serviceId,
    mode,
  );
  const measure = itemMeasureOf(item, service);
  if (measure == null) return 0;
  return measure * unitPrice + pieceWorksOf(item, service, serviceId, mode);
}

/**
 * Narx ko'paytiriladigan o'lchov; o'lchanmagan bo'lsa `null`. SQ_METER — maydon
 * (m²), KG — vazn (kg): ikkalasi ham `area` maydonida.
 */
function itemMeasureOf(
  item: PricedItemInput,
  service: PricedServiceInput,
): number | null {
  if (service.unitType === ServiceUnitType.PIECE) {
    return Math.max(1, item.quantity ?? 1);
  }
  if (
    service.unitType === ServiceUnitType.SQ_METER ||
    service.unitType === ServiceUnitType.KG
  ) {
    return item.area ? Number(item.area) || null : null;
  }
  return null;
}

const pieceCountOf = (item: PricedItemInput, service: PricedServiceInput) =>
  service.unitType === ServiceUnitType.PIECE
    ? Math.max(1, item.quantity ?? 1)
    : 1;

/** Joyida yuvishda qo'shimcha ish yo'q. */
const orderAddonsOf = (mode: CatalogPriceMode) =>
  typeof mode === 'object' &&
  mode?.fulfillmentMode !== OrderFulfillmentMode.ON_SITE
    ? mode?.serviceAddons
    : null;

/** Donasiga narxlangan ishlar puli (`unit_price` ga kirmaydi). */
function pieceWorksOf(
  item: PricedItemInput,
  service: PricedServiceInput,
  serviceId: string | undefined,
  mode: CatalogPriceMode,
): number {
  return (
    itemPieceTotal({ serviceId, addons: item.addons }, orderAddonsOf(mode)) *
    pieceCountOf(item, service)
  );
}

export interface ItemWorkLine {
  name: string;
  per: 'unit' | 'piece';
  /** m² / kg / dona — `per: 'piece'` da dona. */
  measure: number;
  price: number;
  total: number;
}

export interface ItemPriceParts {
  /** Qator summasi — `computeItemLineTotal` bilan teng. */
  lineTotal: number;
  /** Yuvish: birlik narxi va summasi. */
  washPrice: number;
  washTotal: number;
  /** O'z qatorida turadigan ishlar (o'lchanmagan buyumda bo'sh). */
  works: ItemWorkLine[];
}

/**
 * Qator tarkibi: yuvish va alohida turadigan ishlar. `washTotal + works` doim
 * `lineTotal` ga teng. Birlikka narxlangan ish faqat `separate` da ajraladi;
 * qo'lda yozilgan narx ishlar yig'indisidan ham past bo'lsa — ajratilmaydi
 * (yuvish manfiy chiqardi).
 */
export function itemPriceParts(
  item: PricedItemInput,
  service: PricedServiceInput,
  overrides: ServicePriceOverride[] | null | undefined,
  serviceId: string | undefined,
  mode: CatalogPriceMode,
  pricing: AddonPricing | null | undefined,
): ItemPriceParts {
  const unitPrice = resolveItemUnitPrice(
    item,
    service,
    overrides,
    serviceId,
    mode,
  );
  const picked = itemAddonsOf(
    { serviceId, addons: item.addons },
    orderAddonsOf(mode),
  ).filter((a) => Number(a.price) > 0);
  const unitWorks = picked.filter((a) => !isPiecePriced(a));
  const unitSum = unitWorks.reduce((s, a) => s + Number(a.price), 0);
  const split = isSeparateAddons(pricing) && unitSum <= unitPrice + 0.009;
  const washPrice = split ? Math.max(0, unitPrice - unitSum) : unitPrice;
  const measure = itemMeasureOf(item, service);
  if (measure == null) {
    return { lineTotal: 0, washPrice, washTotal: 0, works: [] };
  }
  const pieces = pieceCountOf(item, service);
  const works: ItemWorkLine[] = picked
    .filter((a) => isPiecePriced(a) || split)
    .map((a) => {
      const per = isPiecePriced(a) ? ('piece' as const) : ('unit' as const);
      const of = per === 'piece' ? pieces : measure;
      const price = Number(a.price);
      return { name: a.name, per, measure: of, price, total: of * price };
    });
  const lineTotal = computeItemLineTotal(
    item,
    service,
    overrides,
    serviceId,
    mode,
  );
  return {
    lineTotal,
    washPrice,
    washTotal: lineTotal - works.reduce((s, w) => s + w.total, 0),
    works,
  };
}

/** Ishlar puli — foizli chegirma va xodim foizi bazasidan ayriladigan qism. */
export const itemWorksAmount = (
  ...args: Parameters<typeof itemPriceParts>
): number => itemPriceParts(...args).works.reduce((s, w) => s + w.total, 0);

export function applyOrderDiscount(
  subtotal: number,
  discountTypeOrPercent: OrderDiscountType | number,
  discountValueOrAmount?: string | number | null,
): number {
  if (typeof discountTypeOrPercent === 'number') {
    const { total } = computeOrderDiscountBreakdown(
      subtotal,
      discountTypeOrPercent,
      Number(discountValueOrAmount ?? 0) || 0,
    );
    return total;
  }

  const { percent, amount } = resolveOrderDiscountInputs({
    discountType: discountTypeOrPercent,
    discountValue: discountValueOrAmount,
  });
  return computeOrderDiscountBreakdown(subtotal, percent, amount).total;
}

export function applyOrderDiscountFromOrder(
  subtotal: number,
  order: OrderDiscountInput,
): number {
  const { percent, amount } = resolveOrderDiscountInputs(order);
  return computeOrderDiscountBreakdown(subtotal, percent, amount).total;
}

/**
 * Buyurtmaga bog'langan aksiya qoidasi — narx hisobi uchun kerakli qismi.
 * `fixedAmount` — buyurtma bo'linganda QOTIRILGAN ulush: shunda qoida qayta
 * qo'llanmaydi (aks holda «ko'pi bilan» va «eng kam summa» har yarmida
 * alohida ishlab, chegirma ikki marta berilardi).
 */
export interface OrderPromoRule {
  rewardType: 'percent' | 'amount';
  rewardValue: number;
  maxDiscount: number | null;
  minOrderAmount: number | null;
  fixedAmount: number | null;
}

/**
 * Aksiya qancha chegirma beradi — buyumlar summasidan (qo'lda chegirmasiz).
 * Foizli aksiya `percentBase` dan (`discountBaseOf`), «eng kam summa» sharti esa
 * doim butun summadan: mijoz aynan shuncha buyurtma bergan.
 */
export function computePromoDeduction(
  subtotal: number,
  promo: OrderPromoRule,
  percentBase = subtotal,
): number {
  if (subtotal <= 0) return 0;
  if (promo.fixedAmount != null) {
    return Math.min(Math.max(promo.fixedAmount, 0), subtotal);
  }
  // Shart yakuniy (o'lchangan) summada tekshiriladi — gilam sexda o'lchanadi.
  if (promo.minOrderAmount != null && subtotal < promo.minOrderAmount) return 0;
  let deduction =
    promo.rewardType === 'percent'
      ? (percentBase * promo.rewardValue) / 100
      : promo.rewardValue;
  if (promo.maxDiscount != null && promo.maxDiscount > 0) {
    deduction = Math.min(deduction, promo.maxDiscount);
  }
  return Math.min(Math.max(deduction, 0), subtotal);
}

export interface OrderTotals {
  total: number;
  /**
   * Aksiya bo'lmaganda qanday bo'lardi (faqat qo'lda chegirma bilan) —
   * xodim foizining bazasi. Rahbar qarori 2026-12-02: reklama xarajatini
   * kompaniya ko'taradi, xodim emas. `totalAmount + promo` emas: aksiya
   * qo'lda chegirmadan katta bo'lib uni «yutsa» ham maosh o'zgarmasin.
   */
  prePromoTotal: number;
  /**
   * Xodim foizining bazasi — `orders.pre_promo_total` ga SHU yoziladi. Ishlar
   * alohida hisoblansa va «Xodim foizi ishlardan ham» o'chiq bo'lsa — faqat
   * yuvish summasidan; aks holda `prePromoTotal` ning o'zi.
   */
  payBase: number;
  /** Amalda qo'llangan aksiya chegirmasi; qo'lda chegirma yutsa — 0. */
  promoDeduction: number;
}

/**
 * Buyurtma jami summasi — YAGONA joy. Qo'lda chegirma va aksiya QO'SHILMAYDI:
 * kattasi qo'llanadi (rahbar qarori 2026-12-02; rad etilgani — ikkalasini
 * qo'shish: operator qo'lda chegirma ustiga kod kiritib zarar qilardi). G'olib
 * har qayta hisoblashda qaytadan aniqlanadi — o'lchovdan keyin almashishi mumkin.
 */
export function computeOrderTotals(
  subtotal: number,
  order: OrderDiscountInput,
  promo: OrderPromoRule | null,
  /** Qo'shimcha ishlar puli va buyurtmaga muzlatilgan hisob yo'li. */
  addons: { works: number; pricing: AddonPricing | null | undefined } = {
    works: 0,
    pricing: null,
  },
): OrderTotals {
  const base = discountBaseOf(subtotal, addons.works, addons.pricing);
  const { percent, amount } = resolveOrderDiscountInputs(order);
  const prePromoTotal = computeOrderDiscountBreakdown(
    subtotal,
    percent,
    amount,
    base,
  ).total;
  const payBase = staffPercentSkipsWorks(addons.pricing)
    ? computeOrderDiscountBreakdown(
        Math.max(0, subtotal - addons.works),
        percent,
        amount,
      ).total
    : prePromoTotal;
  if (!promo) {
    return { total: prePromoTotal, prePromoTotal, payBase, promoDeduction: 0 };
  }
  const manualDeduction = subtotal - prePromoTotal;
  const promoDeduction = computePromoDeduction(subtotal, promo, base);
  // Teng bo'lsa — qo'lda chegirma qoladi (aksiya limitini band qilmaydi).
  if (promoDeduction <= manualDeduction + 0.009) {
    return { total: prePromoTotal, prePromoTotal, payBase, promoDeduction: 0 };
  }
  return {
    total: Math.max(0, subtotal - promoDeduction),
    prePromoTotal,
    payBase,
    promoDeduction,
  };
}

/**
 * Xodim foizi (haydovchi, operator) hisoblanadigan summa. Eski buyurtmada
 * `prePromoTotal` bo'sh — u davrda aksiya bo'lmagan, jami summa o'zi.
 */
export function orderPayBase(order: {
  totalAmount: string | number | null;
  prePromoTotal?: string | number | null;
}): number {
  const base =
    order.prePromoTotal != null && order.prePromoTotal !== ''
      ? order.prePromoTotal
      : order.totalAmount;
  return Number(base) || 0;
}

/**
 * Operatorning «eng kam buyurtma summasi» sharti BUTUN buyurtmaga qaraydi:
 * foiz faqat yuvishdan bo'lsa ham mijoz shuncha buyurtma bergan.
 */
export function orderMinCheckAmount(
  order: Parameters<typeof orderPayBase>[0] & {
    addonPricing?: AddonPricing | null;
    addonsAmount?: string | number | null;
  },
): number {
  return (
    orderPayBase(order) +
    (staffPercentSkipsWorks(order.addonPricing)
      ? Number(order.addonsAmount) || 0
      : 0)
  );
}

/**
 * Bir xil ishlar bitta qatorda (chek, bot, Kabinet): «Yig'ib olish · 18 m² ×
 * 1 000 — 18 000». Narxi yoki birligi boshqa bo'lsa — o'z qatorida, aks holda
 * ko'paytma summaga to'g'ri kelmasdi.
 */
export function mergeWorkLines(
  rows: { unitType: ServiceUnitType; works: ItemWorkLine[] }[],
): (Omit<ItemWorkLine, 'per'> & { unitType: ServiceUnitType })[] {
  const out = new Map<
    string,
    Omit<ItemWorkLine, 'per'> & { unitType: ServiceUnitType }
  >();
  for (const row of rows) {
    for (const w of row.works) {
      const unitType = w.per === 'piece' ? ServiceUnitType.PIECE : row.unitType;
      const key = `${w.name.toLowerCase()}|${unitType}|${w.price}`;
      const line = out.get(key) ?? {
        name: w.name,
        unitType,
        measure: 0,
        price: w.price,
        total: 0,
      };
      line.measure = Math.round((line.measure + w.measure) * 100) / 100;
      line.total += w.total;
      out.set(key, line);
    }
  }
  return [...out.values()];
}
