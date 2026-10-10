import { z } from 'zod';
import { isNonNegativeNumber, toNumberValue } from '@/lib/number-format';

/**
 * Kelishilgan xizmat narxi qatori. `minQuantity` — shart: buyurtmadagi shu
 * xizmatning JAMI o'lchovi (m² / kg / dona) shundan oshsa amal qiladi; bo'sh —
 * har doim. Barcha formalar (qabul, tahrir, qo'ng'iroq) shu BITTA sxemani
 * ishlatadi — uch nusxa bo'lsa shart biridan tushib qolardi.
 */
export const servicePriceRuleRowSchema = z.object({
  serviceId: z.string(),
  unitPrice: z.string(),
  minQuantity: z.string().optional(),
  /**
   * «Faqat ma'lum hajmdan» yoqilganmi — FORMA holati, serverga ketmaydi.
   * Komponent ichidagi `useState` bo'lganda yoqilgan-u bo'sh qolgan shart
   * jimgina «har doim» bo'lib saqlanardi; endi validatsiya uni to'xtatadi.
   */
  conditional: z.boolean().optional(),
});

export type ServicePriceRuleRow = z.infer<typeof servicePriceRuleRowSchema>;

export type DiscountFormFields = {
  discountEnabled: boolean;
  servicePriceEnabled: boolean;
  discountPercent: string;
  discountAmount: string;
  servicePriceOverrides: ServicePriceRuleRow[];
};

/** Qatorning hajm chegarasi soni; bo'sh yoki 0 — shartsiz. */
export function ruleRowThreshold(row: Pick<ServicePriceRuleRow, 'minQuantity'>) {
  const n = toNumberValue(row.minQuantity ?? '') ?? 0;
  return n > 0 ? n : 0;
}

/**
 * Foizdan narx: kelishuv paytidagi tizim narxidan, so'mga yaxlitlangan.
 * Foiz faqat KIRITISH usuli — saqlanadigani so'm: mijozga aytilgan narx
 * katalog keyin o'zgarsa ham o'zgarmasin (narx muzlatish qoidasi).
 */
export function priceFromPercent(catalogPrice: string, percent: string): string {
  const base = toNumberValue(catalogPrice) ?? 0;
  const p = toNumberValue(percent);
  if (!base || p == null || p < 0 || p > 100) return '';
  return String(Math.round(base * (1 - p / 100)));
}

/** Kiritilgan narxdan foiz (rejim almashganda qiymat yo'qolmasin). */
export function percentFromPrice(
  catalogPrice: string | undefined,
  price: string | undefined,
): string {
  const base = toNumberValue(catalogPrice ?? '') ?? 0;
  const value = toNumberValue(price ?? '');
  if (!base || value == null || value > base) return '';
  return String(Math.round((1 - value / base) * 1000) / 10);
}

/**
 * Javobdagi qoidalardan forma qatorlari. QOIDA o'qiladi, amaldagi narx
 * emas: amaldagisi shartsiz bo'lib qaytsa, saqlashda shart yo'qolardi.
 */
export function ruleRowsFromOrder(order: {
  servicePriceRules?: { serviceId: string; unitPrice: string; minQuantity?: string | null }[] | null;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
}): ServicePriceRuleRow[] {
  const rows = order.servicePriceRules ?? order.servicePriceOverrides ?? [];
  return rows.map((row) => ({
    serviceId: row.serviceId,
    unitPrice: row.unitPrice,
    minQuantity:
      'minQuantity' in row && row.minQuantity && Number(row.minQuantity) > 0
        ? String(Number(row.minQuantity))
        : '',
    conditional:
      'minQuantity' in row && !!row.minQuantity && Number(row.minQuantity) > 0,
  }));
}

/** Haqiqiy chegirma (foiz / summa) — kelishilgan narxdan alohida. */
export function validateOrderDiscountFields(
  data: Pick<
    DiscountFormFields,
    'discountEnabled' | 'discountPercent' | 'discountAmount'
  >,
  ctx: z.RefinementCtx,
) {
  if (!data.discountEnabled) return;

  const percent =
    data.discountPercent && isNonNegativeNumber(data.discountPercent)
      ? Number(data.discountPercent)
      : 0;
  const amount =
    data.discountAmount && isNonNegativeNumber(data.discountAmount)
      ? Number(data.discountAmount)
      : 0;

  if (data.discountPercent && !isNonNegativeNumber(data.discountPercent)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Foizni kiriting',
      path: ['discountPercent'],
    });
  } else if (percent > 100) {
    ctx.addIssue({
      code: 'custom',
      message: 'Foiz 100 dan oshmasligi kerak',
      path: ['discountPercent'],
    });
  }

  if (data.discountAmount && !isNonNegativeNumber(data.discountAmount)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Chegirma summasini kiriting',
      path: ['discountAmount'],
    });
  }

  if (percent === 0 && amount === 0) {
    ctx.addIssue({
      code: 'custom',
      message: 'Foiz yoki summa kiriting',
      path: ['discountPercent'],
    });
  }
}

/** Kelishilgan xizmat narxi — chegirmadan mustaqil (pastga ham, yuqoriga ham). */
export function validateServicePriceFields(
  data: Pick<
    DiscountFormFields,
    'servicePriceEnabled' | 'servicePriceOverrides'
  >,
  ctx: z.RefinementCtx,
) {
  if (!data.servicePriceEnabled) return;

  const validRows = data.servicePriceOverrides.filter(
    (row) =>
      row.serviceId && row.unitPrice && isNonNegativeNumber(row.unitPrice),
  );

  const seen = new Set<string>();
  data.servicePriceOverrides.forEach((row, index) => {
    if (!row.serviceId && !row.unitPrice) return;
    if (row.conditional && !ruleRowThreshold(row)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Qaysi hajmdan ekanini kiriting',
        path: ['servicePriceOverrides', index, 'minQuantity'],
      });
    } else if (row.minQuantity && !isNonNegativeNumber(row.minQuantity)) {
      ctx.addIssue({
        code: 'custom',
        message: "Hajmni son bilan kiriting",
        path: ['servicePriceOverrides', index, 'minQuantity'],
      });
    }
    // Bitta xizmatda bir xil chegara ikki marta — qaysi narx amal qilishi
    // noaniq (server ham rad etadi).
    const key = `${row.serviceId}:${ruleRowThreshold(row)}`;
    if (row.serviceId && seen.has(key)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Bu xizmatga shu hajm uchun narx allaqachon kiritilgan',
        path: ['servicePriceOverrides', index, 'minQuantity'],
      });
    }
    seen.add(key);
    if (!row.serviceId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Xizmatni tanlang',
        path: ['servicePriceOverrides', index, 'serviceId'],
      });
    }
    if (!row.unitPrice || !isNonNegativeNumber(row.unitPrice)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Narxni kiriting',
        path: ['servicePriceOverrides', index, 'unitPrice'],
      });
    }
  });

  if (!validRows.length) {
    ctx.addIssue({
      code: 'custom',
      message: 'Kamida bitta kelishilgan narx kiriting',
      path: ['servicePriceOverrides'],
    });
  }
}

export function validatePricingAdjustmentFields(
  data: DiscountFormFields,
  ctx: z.RefinementCtx,
) {
  validateOrderDiscountFields(data, ctx);
  validateServicePriceFields(data, ctx);
}
