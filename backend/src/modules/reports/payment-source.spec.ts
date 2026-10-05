import { isCollectedByStaff } from './payment-source';

describe('isCollectedByStaff — xodimdan qabul qilingan pul', () => {
  it('haydovchi yig\'ib, kassir tasdiqlagan — xodimdan', () => {
    expect(isCollectedByStaff({ collectedById: 'driver', confirmedById: 'cashier' })).toBe(true);
  });
  it('kassir o\'zi olgan — xodimdan EMAS', () => {
    expect(isCollectedByStaff({ collectedById: 'cashier', confirmedById: 'cashier' })).toBe(false);
  });
  it('hali tasdiqlanmagan yoki yig\'uvchisiz — xodimdan EMAS', () => {
    expect(isCollectedByStaff({ collectedById: 'driver', confirmedById: null })).toBe(false);
    expect(isCollectedByStaff({ collectedById: null, confirmedById: 'cashier' })).toBe(false);
  });
});
