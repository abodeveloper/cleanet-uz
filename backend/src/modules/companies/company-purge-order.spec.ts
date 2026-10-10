import { orderTablesForPurge } from './company-purge-order';
import {
  LOGIN_PHONE_PATTERN,
  normalizeLoginPhone,
} from '../../common/utils/login-phone.util';

describe("korxonani o'chirish tartibi", () => {
  const before = (order: string[], first: string, second: string) =>
    expect(order.indexOf(first)).toBeLessThan(order.indexOf(second));

  it('bola jadval otadan oldin tozalanadi', () => {
    const order = orderTablesForPurge(
      ['customers', 'money_places', 'orders', 'order_items', 'services'],
      [
        { child: 'orders', parent: 'customers' },
        { child: 'order_items', parent: 'services' },
      ],
    );

    before(order, 'orders', 'customers');
    before(order, 'order_items', 'services');
    expect(order).toHaveLength(5);
  });

  it('zanjir bo’lsa ham tartib saqlanadi', () => {
    const order = orderTablesForPurge(
      ['a', 'b', 'c'],
      [
        { child: 'b', parent: 'a' },
        { child: 'c', parent: 'b' },
      ],
    );

    expect(order).toEqual(['c', 'b', 'a']);
  });

  it('o’ziga va ro’yxatdan tashqariga bog’lanish e’tiborga olinmaydi', () => {
    const order = orderTablesForPurge(
      ['users'],
      [
        { child: 'users', parent: 'users' },
        { child: 'users', parent: 'companies' },
      ],
    );

    expect(order).toEqual(['users']);
  });

  it('aylanma bog’lanishda hech bir jadval tushib qolmaydi', () => {
    const order = orderTablesForPurge(
      ['a', 'b', 'c'],
      [
        { child: 'a', parent: 'b' },
        { child: 'b', parent: 'a' },
      ],
    );

    expect([...order].sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('kirish telefoni', () => {
  it.each([
    ['+998901234567', '+998901234567'],
    ['998901234567', '+998901234567'],
    ['+998 (90) 123-45-67', '+998901234567'],
    ['901234567', '+998901234567'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeLoginPhone(raw)).toBe(expected);
  });

  it.each(['12345', '+7 900 123 45 67', 'abc', '8901234567'])(
    'tanib bo’lmagan «%s» taxmin qilinmaydi va rad etiladi',
    (raw) => {
      expect(LOGIN_PHONE_PATTERN.test(String(normalizeLoginPhone(raw)))).toBe(
        false,
      );
    },
  );
});
