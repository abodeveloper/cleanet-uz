import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leadSteps } from './lead-steps';

const states = (r: Parameters<typeof leadSteps>[0]) =>
  leadSteps(r).map((s) => `${s.label}:${s.state}`);

describe('murojaat bosqichlari (ish joyi tepasidagi qator)', () => {
  it('yangi murojaat — birinchi qadam hozirgi', () => {
    expect(states({ status: 'pending', stage: 'new', callbackAt: null })).toEqual([
      'new:now',
      'working:todo',
      'later:todo',
      'converted:todo',
    ]);
  });

  it('AI gaplashayotgan — birinchi qadam nomi «AI»', () => {
    expect(states({ status: 'pending', stage: 'ai', callbackAt: null })[0]).toBe('ai:now');
  });

  it('keyinroqqa qoldirilgan — oldingi ikki qadam o‘tilgan', () => {
    expect(
      states({ status: 'pending', stage: 'later', callbackAt: '2026-11-22T10:00:00Z' }),
    ).toEqual(['new:done', 'working:done', 'later:now', 'converted:todo']);
  });

  it('buyurtma ochildi — «Keyinroq» bosilmagan bo‘lsa o‘tilgan qadam emas', () => {
    expect(states({ status: 'converted', stage: 'closed', callbackAt: null })).toEqual([
      'new:done',
      'working:done',
      'later:todo',
      'converted:now',
    ]);
  });

  it('buyurtmasiz yopilgan — oxirgi qadam «Buyurtmasiz yopildi»', () => {
    expect(states({ status: 'declined', stage: 'closed', callbackAt: null }).at(-1)).toBe(
      'lost:now',
    );
  });
});

describe('«Qo‘ng‘iroq keldi» — bitta murojaat ish joyi', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, p), 'utf8');

  it('kiruvchi qo‘ng‘iroq kartasi «Mijoz bilan aloqa» formasiga emas, Murojaatlarga olib boradi', () => {
    const src = read('../../telephony-call/incoming-call.ts');
    expect(src).toContain('/order-requests?');
    expect(src).not.toContain('/orders/new');
  });

  it('menyuda «Mijoz bilan aloqa» bandi yo‘q (natija bitta joyda yoziladi)', () => {
    const src = read('../../../lib/role-access.ts');
    expect(src).not.toMatch(/to: '\/orders\/new', labelKey: 'nav\.customerContact'/);
  });

  it('natija oynasida oldindan hech narsa tanlanmagan', () => {
    const src = read('../../../components/order-requests/request-parts.tsx');
    expect(src).toContain('useState<Choice | null>(null)');
  });
});
