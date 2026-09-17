import { BadRequestException } from '@nestjs/common';
import { PaymentMethod } from '../enums';

export function tenderLineNeedsReceipt(method: PaymentMethod): boolean {
  return method !== PaymentMethod.CASH;
}

export function assertTenderLineReceipt(line: {
  paymentMethod: PaymentMethod;
  amount: number;
  receiptUrl?: string | null;
}): void {
  if (!tenderLineNeedsReceipt(line.paymentMethod)) return;
  if (!(line.amount > 0.01)) return;
  if (!line.receiptUrl?.trim()) {
    throw new BadRequestException(
      'Click to\'lovi uchun chek rasmi majburiy',
    );
  }
}
