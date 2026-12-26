import { inboxStart, type InboxTodo } from './request-inbox';

const todo = (n: Partial<InboxTodo> = {}): InboxTodo => ({
  mineWaiting: 0,
  mineDue: 0,
  unownedWaiting: 0,
  unownedDue: 0,
  allWaiting: 0,
  allDue: 0,
  ...n,
});

describe('«Murojaatlar» qayerda ochiladi', () => {
  it('operator: o‘zida kutayotgan yo‘q, mas‘ulsiz bor — «Mas‘ulsiz»', () => {
    expect(inboxStart(true, todo({ unownedWaiting: 4 }))).toEqual({
      scope: 'unowned',
      view: 'waiting',
    });
  });

  it('operator: o‘zining ishi har doim oldin', () => {
    expect(
      inboxStart(true, todo({ mineWaiting: 1, mineDue: 2, unownedWaiting: 4 })),
    ).toEqual({ scope: 'mine', view: 'waiting' });
    expect(inboxStart(true, todo({ mineDue: 1, unownedWaiting: 4 }))).toEqual({
      scope: 'mine',
      view: 'due',
    });
  });

  it('ish yo‘q — odatdagi joy', () => {
    expect(inboxStart(true, todo())).toEqual({
      scope: 'mine',
      view: 'waiting',
    });
    expect(inboxStart(false, todo())).toEqual({
      scope: 'all',
      view: 'waiting',
    });
  });

  it('rahbar va menejer: faqat vaqti kelgani bo‘lsa — o‘sha holat', () => {
    expect(inboxStart(false, todo({ allDue: 2 }))).toEqual({
      scope: 'all',
      view: 'due',
    });
    expect(inboxStart(false, todo({ allWaiting: 1, allDue: 2 })).view).toBe(
      'waiting',
    );
  });
});
