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
}): Array<'money' | 'orderReopen'> {
  const warnings: Array<'money' | 'orderReopen'> = [];
  const compensated = Number(input.compensatedAmount ?? 0);
  const penalty = Number(input.penaltyAmount ?? 0);
  if (compensated > 0.01 || penalty > 0.01) {
    warnings.push('money');
  }
  if (input.orderStatus === 'completed') {
    warnings.push('orderReopen');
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
    parts.push(
      t(
        key === 'money'
          ? 'losses.foundConfirm.moneyWarning'
          : 'losses.foundConfirm.orderReopenWarning',
      ),
    );
  }
  return parts.join('\n\n');
}
