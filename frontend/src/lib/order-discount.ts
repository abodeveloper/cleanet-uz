export interface OrderDiscountFields {
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
}

export function resolveOrderDiscountInputs(order: OrderDiscountFields): {
  percent: number;
  amount: number;
} {
  const percent = Number(order.discountPercent ?? 0) || 0;

  if (percent === 0 && order.discountType === 'percent') {
    return {
      percent: Number(order.discountValue ?? 0) || 0,
      amount: 0,
    };
  }

  if (percent === 0 && order.discountType === 'amount') {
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

export function computeOrderDiscountBreakdown(
  subtotal: number,
  percent: number,
  amount: number,
  /** Foiz olinadigan summa (`discountBaseOf`): ishlar alohida bo'lsa — faqat yuvish. */
  percentBase = subtotal,
) {
  const percentDeduction = percent > 0 ? percentBase * (percent / 100) : 0;
  const afterPercent = subtotal - percentDeduction;
  const amountDeduction = amount > 0 ? Math.min(amount, afterPercent) : 0;
  const total = Math.max(0, afterPercent - amountDeduction);

  return { total, percentDeduction, amountDeduction };
}

/** Buyurtma foiz/summa chegirmasi yoqilganmi (kelishilgan narx emas). */
export function hasOrderPercentOrAmountDiscount(order: OrderDiscountFields): boolean {
  const { percent, amount } = resolveOrderDiscountInputs(order);
  return percent > 0 || amount > 0;
}

/** Qabulda kelishilgan xizmat narxi bor-yo‘qligi. */
/**
 * Buyurtmada kelishilgan narx BORMI — QOIDA bo'yicha. Shartli narx hajm
 * chegarasiga hali yetmagan bo'lsa amaldagi ro'yxat bo'sh bo'ladi, lekin
 * kelishuv bor: unga qarasak tahrir oynasi o'chirgichni o'chiq ochib,
 * saqlashda qoidani o'chirib yuborardi.
 */
export function hasServicePriceOverrides(order: {
  servicePriceOverrides?: { serviceId: string }[] | null;
  servicePriceRules?: { serviceId: string }[] | null;
}): boolean {
  const rows = order.servicePriceRules ?? order.servicePriceOverrides ?? [];
  return rows.some((row) => row.serviceId);
}

/** Narx sozlamasidan birortasi (chegirma yoki kelishuv) qo‘llanganmi. */
export function hasOrderDiscountEnabled(order: {
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  servicePriceOverrides?: { serviceId: string }[] | null;
  servicePriceRules?: { serviceId: string }[] | null;
}): boolean {
  return (
    hasOrderPercentOrAmountDiscount(order) || hasServicePriceOverrides(order)
  );
}
