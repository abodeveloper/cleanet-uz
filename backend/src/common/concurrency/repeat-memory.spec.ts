import { RepeatMemory } from './repeat-memory';

describe('RepeatMemory', () => {
  let now = 0;
  const memory = () => new RepeatMemory(10_000, () => now);

  beforeEach(() => {
    now = 1_000;
  });

  it('shu oynada takrorlangan so‘rov birinchi javobni oladi', () => {
    const m = memory();
    m.remember('a', { id: 1 });
    now += 9_000;
    expect(m.recall('a')).toEqual({ value: { id: 1 } });
    expect(m.recall('b')).toBeNull();
  });

  it('vaqt o‘tgach xuddi shunday amal yana mumkin va xotira bo‘shaydi', () => {
    const m = memory();
    m.remember('a', 1);
    now += 10_001;
    expect(m.recall('a')).toBeNull();
    expect(m.size).toBe(0);
  });

  it('javobi bo‘sh amal ham eslab qolinadi', () => {
    const m = memory();
    m.remember('a', undefined);
    expect(m.recall('a')).toEqual({ value: undefined });
  });
});
