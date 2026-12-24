import { describe, expect, it } from 'vitest';
import {
  giftBonusSplit,
  giftDefaultPercent,
  giftDraftError,
  giftInput,
  giftPercentPresets,
  type GiftDraft,
} from './gift-draft';

const draft: GiftDraft = {
  reason: 'late',
  kind: 'discount',
  rewardType: 'percent',
  value: '20',
  days: 30,
  orderId: '',
  note: '',
  notify: true,
};

describe("sovg'a oynasi qoidalari", () => {
  it('tez tugmalar chegaradan oshmaydi va 100% taklif qilinmaydi', () => {
    expect(giftPercentPresets(30)).toEqual([5, 10, 15, 20, 30]);
    expect(giftPercentPresets(12)).toEqual([5, 10, 12]);
    expect(giftPercentPresets(100)).toEqual([5, 10, 15, 20, 30]);
  });

  it("chegara 20% dan past bo'lsa oyna yaroqli qiymat bilan ochiladi", () => {
    expect(giftDefaultPercent(30)).toBe('20');
    const value = giftDefaultPercent(10);
    expect(giftDraftError({ ...draft, value }, 10)).toBeNull();
  });

  it('sabab tanlanmasa berilmaydi; summa va foiz chegarasi', () => {
    expect(giftDraftError({ ...draft, reason: null }, 30)).toEqual({ field: 'reason', key: 'reason' });
    expect(giftDraftError({ ...draft, value: '' }, 30)?.key).toBe('value');
    expect(giftDraftError({ ...draft, value: '31' }, 30)?.key).toBe('percent');
    expect(giftDraftError({ ...draft, kind: 'bonus', value: '500' }, 30)?.key).toBe('amount');
    expect(giftDraftError({ ...draft, rewardType: 'amount', value: '20000' }, 30)).toBeNull();
  });

  it("bonusda foiz va muddat yuborilmaydi; bo'sh izoh ham", () => {
    expect(giftInput({ ...draft, reason: 'loyal', kind: 'bonus', value: '20000', note: ' ' })).toEqual({
      kind: 'bonus',
      reason: 'loyal',
      rewardType: undefined,
      value: 20000,
      validDays: undefined,
      orderId: undefined,
      note: undefined,
      notify: true,
    });
  });

  it('bonus avval ochiq buyurtmaga, qolgani balansga', () => {
    const open = [{ orderNumber: 12, amount: 60_000 }];
    expect(giftBonusSplit(40_000, 0, open)).toEqual({ used: [{ orderNumber: 12, amount: 40_000 }], balance: 0 });
    expect(giftBonusSplit(90_000, 0, open)).toEqual({ used: open, balance: 30_000 });
    expect(giftBonusSplit(20_000, 5_000, [])).toEqual({ used: [], balance: 25_000 });
  });
});
