import type { TenderLineData } from '@/modules/orders';

export function tenderLineNeedsReceipt(method: string): boolean {
  return method !== 'cash';
}

/** Musbat summali naqd bo'lmagan qatorda chek yo'qmi. */
export function nonCashTenderMissingReceipt(
  lines: Array<
    Pick<TenderLineData, 'paymentMethod' | 'amount' | 'receiptUrl'>
  >,
): boolean {
  return lines.some((line) => {
    const amount = Number(line.amount) || 0;
    if (amount <= 0.01) return false;
    return (
      tenderLineNeedsReceipt(line.paymentMethod) && !line.receiptUrl?.trim()
    );
  });
}
