import { describe, expect, it } from 'vitest';
import { promoTextChecks } from './index';

const levels = (text: string) =>
  Object.fromEntries(promoTextChecks(text, `Toza: ${text}`).map((c) => [c.key, c.level]));

describe('promoTextChecks', () => {
  it('yaxshi matn — hammasi joyida', () => {
    expect(levels('Gilam yuvishga 20% chegirma 15-dekabrgacha. Tel: 90 123 45 67')).toEqual({
      latin: 'ok',
      parts: 'ok',
      deadline: 'ok',
      phone: 'ok',
    });
  });
  it('kirill, muddatsiz, telefonsiz — ogohlantirish', () => {
    expect(levels('Гилам ювиш арзон')).toMatchObject({ latin: 'warn', deadline: 'warn', phone: 'warn' });
  });
  it('«eng arzon» — da’vo; $ — xato; sovg‘a — eslatma', () => {
    const c = promoTextChecks('Eng arzon narx 5$! Sovg‘a bor', 'Toza: Eng arzon narx 5$! Sovg‘a bor');
    expect(c.find((x) => x.key === 'claim')).toMatchObject({ level: 'warn', word: 'Eng arzon' });
    expect(c.find((x) => x.key === 'currency')?.level).toBe('error');
    expect(c.find((x) => x.key === 'prize')?.level).toBe('info');
  });
  it('2 SMS dan uzun — xato', () => {
    const long = 'a'.repeat(330);
    expect(levels(long).parts).toBe('error');
  });
});
