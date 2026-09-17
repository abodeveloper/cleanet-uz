import { BadRequestException } from '@nestjs/common';
import { PaymentMethod } from '../enums';
import { assertTenderLineReceipt } from './tender-receipt.util';

describe('assertTenderLineReceipt', () => {
  it('naqd uchun chek talab qilmaydi', () => {
    expect(() =>
      assertTenderLineReceipt({
        paymentMethod: PaymentMethod.CASH,
        amount: 10_000,
      }),
    ).not.toThrow();
  });

  it('Click uchun chek majburiy', () => {
    expect(() =>
      assertTenderLineReceipt({
        paymentMethod: PaymentMethod.CLICK,
        amount: 10_000,
      }),
    ).toThrow(BadRequestException);
  });

  it('Click uchun bo‘sh chek rad etiladi', () => {
    expect(() =>
      assertTenderLineReceipt({
        paymentMethod: PaymentMethod.CLICK,
        amount: 5_000,
        receiptUrl: '   ',
      }),
    ).toThrow(BadRequestException);
  });

  it('chek bo‘lsa o‘tadi', () => {
    expect(() =>
      assertTenderLineReceipt({
        paymentMethod: PaymentMethod.CLICK,
        amount: 10_000,
        receiptUrl: '/uploads/receipt.jpg',
      }),
    ).not.toThrow();
  });
});
