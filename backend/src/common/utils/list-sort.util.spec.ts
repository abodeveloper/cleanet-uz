import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const SRC = join(__dirname, '..', '..');

/** `applyListSort(` chaqiruvlarining matni (qavslar mosligi bo'yicha). */
function sortCalls(source: string): string[] {
  const calls: string[] = [];
  let at = source.indexOf('applyListSort(');
  while (at !== -1) {
    let depth = 0;
    let end = source.indexOf('(', at);
    do {
      if (source[end] === '(') depth++;
      if (source[end] === ')') depth--;
      end++;
    } while (depth > 0 && end < source.length);
    calls.push(source.slice(at, end));
    at = source.indexOf('applyListSort(', end);
  }
  return calls;
}

describe('applyListSort ustunlari', () => {
  /*
   * TypeORM `skip/take` + join da saralashni «alias.maydon» deb bo'ladi:
   * `CAST(order.totalAmount AS DECIMAL)` ro'yxatni 500 xato bilan yiqitgan
   * (2026-12-20). Pul ustunlari bazada shundoq ham `decimal`.
   */
  it('faqat alias.maydon — SQL ifoda emas', () => {
    const calls = readdirSync(SRC, { recursive: true })
      .map(String)
      .filter((f) => f.endsWith('.service.ts'))
      .flatMap((f) =>
        sortCalls(readFileSync(join(SRC, f), 'utf8')).map((c) => [f, c]),
      );
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter(([, c]) => c.includes('CAST(')).map(([f]) => f)).toEqual(
      [],
    );
  });
});
