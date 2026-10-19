import { onlineClickLinkState } from './advance-payment.util';

/**
 * Ochiq Click havolasining holati — haydovchi ekrani shunga qaraydi
 * (`frontend/src/modules/payments/utils/click-link-state.ts`).
 * Faqat Prepare o'tgan havola «hozir to'lanmoqda»: mijoz botda bosib
 * to'lamagan havola yakunlash oynasini qulflamasligi kerak.
 */
const base = {
  id: 'p1',
  type: 'order',
  status: 'pending',
  amount: '268000.00',
  paymentMethod: 'click',
  externalProvider: 'click',
};

describe('onlineClickLinkState', () => {
  it('botdan ochilgan, to‘lanmagan havola', () => {
    expect(onlineClickLinkState({ ...base, recordedById: null })).toEqual({
      inProgress: false,
      byCustomer: true,
    });
  });

  it('mijoz hozir to‘layapti (Prepare)', () => {
    expect(
      onlineClickLinkState({
        ...base,
        recordedById: 'driver-1',
        externalPrepareId: '123',
      }),
    ).toEqual({ inProgress: true, byCustomer: false });
  });
});
