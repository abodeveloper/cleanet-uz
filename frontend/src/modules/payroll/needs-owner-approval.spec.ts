import { describe, expect, it } from 'vitest';
import { needsOwnerApproval } from './needs-owner-approval';

describe('kassirga pul — rahbar tasdig‘i kerakmi', () => {
  const cashier = { id: 'c', role: 'cashier' };
  it('o‘ziga va boshqa kassirga — ha, boshqa xodimga — yo‘q', () => {
    expect(needsOwnerApproval(cashier, { id: 'c', role: 'cashier' })).toBe('self');
    expect(needsOwnerApproval(cashier, { id: 'c2', role: 'cashier' })).toBe('cashier');
    expect(needsOwnerApproval(cashier, { id: 'w', role: 'washer' })).toBeNull();
  });
  it('rahbar kassirga bersa — darhol; xodim tanlanmagan — yo‘q', () => {
    expect(needsOwnerApproval({ id: 'a', role: 'company_admin' }, { id: 'c', role: 'cashier' })).toBeNull();
    expect(needsOwnerApproval(cashier, { id: '' })).toBeNull();
  });
});
