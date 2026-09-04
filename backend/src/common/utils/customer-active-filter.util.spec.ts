import { resolveCustomerActiveFilter } from './customer-active-filter.util';

describe('resolveCustomerActiveFilter', () => {
  it('defaults to active-only when filter is omitted or empty', () => {
    expect(resolveCustomerActiveFilter()).toBe('active');
    expect(resolveCustomerActiveFilter('')).toBe('active');
    expect(resolveCustomerActiveFilter('true')).toBe('active');
  });

  it('returns inactive for false', () => {
    expect(resolveCustomerActiveFilter('false')).toBe('inactive');
  });

  it('returns all for explicit all', () => {
    expect(resolveCustomerActiveFilter('all')).toBe('all');
  });
});
