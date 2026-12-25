export type FoundConfirmWarning = 'money' | 'orderReopen' | 'cancelledReopen';

export const FOUND_WARNING_KEYS: Record<FoundConfirmWarning, string> = {
  money: 'losses.foundConfirm.moneyWarning',
  orderReopen: 'losses.foundConfirm.orderReopenWarning',
  cancelledReopen: 'losses.foundConfirm.cancelledReopenWarning',
};

/** Bekor qilingan buyurtmada buyum oqimga qaytmaydi — matn ham shuni aytadi. */
export function foundDescriptionKey(input: {
  orderStatus?: string | null;
  orderCancelledByStaff?: boolean;
}): string {
  return input.orderStatus === 'cancelled' && input.orderCancelledByStaff
    ? 'losses.foundConfirm.descriptionCancelled'
    : 'losses.foundConfirm.description';
}

/**
 * «Topildi» tasdiqidagi qo'shimcha ogohlantirishlar.
 *
 * Tizim jarima/tovonni O'ZI o'chirmaydi va yopilgan buyurtmani qayta
 * ochishi mumkin — buni oldindan aytmasa rahbar keyin chalkashadi.
 */
export function foundConfirmWarnings(input: {
  compensatedAmount?: string | number | null;
  penaltyAmount?: string | number | null;
  orderStatus?: string | null;
  orderCancelledByStaff?: boolean;
}): FoundConfirmWarning[] {
  const warnings: FoundConfirmWarning[] = [];
  const compensated = Number(input.compensatedAmount ?? 0);
  const penalty = Number(input.penaltyAmount ?? 0);
  if (compensated > 0.01 || penalty > 0.01) {
    warnings.push('money');
  }
  if (input.orderStatus === 'completed') {
    warnings.push('orderReopen');
  }
  // Yagona gilam topilmagani uchun bekor bo'lgan buyurtma. `false` ANIQ
  // kelganda: maydonni bilmagan chaqiruvchi (mobil) noto'g'ri aytmasin.
  if (input.orderStatus === 'cancelled' && input.orderCancelledByStaff === false) {
    warnings.push('cancelledReopen');
  }
  return warnings;
}

/** ConfirmSheet uchun — ogohlantirishlarni asosiy matnga qo'shadi. */
export function foundConfirmDescription(
  t: (key: string, params?: Record<string, string | number>) => string,
  input: {
    shortId: string;
    orderNumber: string | number;
    compensatedAmount?: string | number | null;
    penaltyAmount?: string | number | null;
    orderStatus?: string | null;
  },
): string {
  const parts = [
    t('losses.foundConfirm.description', {
      shortId: input.shortId,
      orderNumber: input.orderNumber,
    }),
  ];
  for (const key of foundConfirmWarnings(input)) {
    parts.push(t(FOUND_WARNING_KEYS[key]));
  }
  return parts.join('\n\n');
}
