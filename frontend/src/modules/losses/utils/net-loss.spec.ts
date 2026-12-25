import { describe, expect, it } from 'vitest';
import { netLossState } from './net-loss';
import { foundConfirmWarnings, foundDescriptionKey } from './found-confirm';

const row = (over: Partial<Parameters<typeof netLossState>[0]>) => ({
  status: 'resolved',
  outcome: 'written_off',
  compensatedAmount: '0.00',
  penaltyAmount: '0.00',
  ...over,
});

describe('netLossState', () => {
  it('topilgan buyumda ham yozilgan pul yashirilmaydi', () => {
    expect(netLossState(row({ outcome: 'found', compensatedAmount: '50000.00' }))).toBe('amount');
    expect(netLossState(row({ outcome: 'entry_error', penaltyAmount: '20000.00' }))).toBe('amount');
  });
  it('tovon to‘lanadi, lekin summa yo‘q — «zarar yo‘q» emas', () => {
    expect(netLossState(row({ outcome: 'compensated' }))).toBe('unrecorded');
  });
  it('pulsiz yopilgan va ochiq ish farqlanadi', () => {
    expect(netLossState(row({}))).toBe('none');
    expect(netLossState(row({ status: 'open', outcome: null }))).toBe('pending');
  });
});

describe('«Topildi» tasdig‘i — bekor buyurtma', () => {
  it('odam bekor qilgani qayta ochilmaydi, matn ham shuni aytadi', () => {
    const o = { orderStatus: 'cancelled', orderCancelledByStaff: true };
    expect(foundConfirmWarnings(o)).toEqual([]);
    expect(foundDescriptionKey(o)).toBe('losses.foundConfirm.descriptionCancelled');
  });
  it('yagona gilam sababli bekor bo‘lgani qayta ochiladi', () => {
    const o = { orderStatus: 'cancelled', orderCancelledByStaff: false };
    expect(foundConfirmWarnings(o)).toEqual(['cancelledReopen']);
    expect(foundDescriptionKey(o)).toBe('losses.foundConfirm.description');
  });
});
