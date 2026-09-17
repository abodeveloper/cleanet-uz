import {
  findOnlinePendingOrderPayment,
  hasSettledAdvance,
  isOnlinePendingAdvance,
  isOnlinePendingOrderPayment,
  isSettledAdvance,
  sumSettledAdvanceTotal,
  sumSettledPaidByMethod,
} from './advance-payment.util';
import { PaymentMethod, PaymentStatus, PaymentType } from '../enums';

describe('advance-payment.util', () => {
  const manualPending = {
    id: '1',
    type: PaymentType.ADVANCE,
    status: PaymentStatus.PENDING,
    amount: '12000',
    paymentMethod: 'cash',
    externalProvider: null,
  };
  const onlinePending = {
    id: '2',
    type: PaymentType.ADVANCE,
    status: PaymentStatus.PENDING,
    amount: '12000',
    paymentMethod: 'click',
    externalProvider: 'click',
  };
  const onlineDone = {
    id: '3',
    type: PaymentType.ADVANCE,
    status: PaymentStatus.COMPLETED,
    amount: '12000',
    paymentMethod: 'click',
    externalProvider: 'click',
  };
  const onlineOrderPending = {
    id: '4',
    type: PaymentType.ORDER,
    status: PaymentStatus.PENDING,
    amount: '50000',
    paymentMethod: 'click',
    externalProvider: 'click',
  };
  const orderCash = {
    id: '5',
    type: PaymentType.ORDER,
    status: PaymentStatus.COMPLETED,
    amount: '30000',
    paymentMethod: PaymentMethod.CASH,
  };
  const orderClick = {
    id: '6',
    type: PaymentType.ORDER,
    status: PaymentStatus.COMPLETED,
    amount: '45000',
    paymentMethod: PaymentMethod.CLICK,
    externalProvider: 'click',
  };

  it('onlayn PENDING — hali olingan emas', () => {
    expect(isSettledAdvance(onlinePending)).toBe(false);
    expect(isOnlinePendingAdvance(onlinePending)).toBe(true);
    expect(hasSettledAdvance([onlinePending])).toBe(false);
    expect(sumSettledAdvanceTotal([onlinePending])).toBe('0.00');
  });

  it('qo‘lda PENDING va COMPLETED — olingan', () => {
    expect(isSettledAdvance(manualPending)).toBe(true);
    expect(isSettledAdvance(onlineDone)).toBe(true);
    expect(sumSettledAdvanceTotal([manualPending, onlinePending])).toBe(
      '12000.00',
    );
  });

  it('yakuniy onlayn PENDING — alohida topiladi', () => {
    expect(isOnlinePendingOrderPayment(onlineOrderPending)).toBe(true);
    expect(isOnlinePendingOrderPayment(onlinePending)).toBe(false);
    expect(
      findOnlinePendingOrderPayment([onlinePending, onlineOrderPending])?.id,
    ).toBe('4');
  });

  it('usul bo‘yicha yig‘indi — onlayn PENDING hisobga kirmaydi', () => {
    expect(
      sumSettledPaidByMethod([
        manualPending,
        onlinePending,
        onlineDone,
        onlineOrderPending,
        orderCash,
        orderClick,
      ]),
    ).toEqual({ cash: '42000.00', click: '57000.00' });
  });
});
