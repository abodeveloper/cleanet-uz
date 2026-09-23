import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  currentRateSince,
  currentRateState,
  describeRateChanges,
  upcomingRateChange,
} from './base-rate-history';
import type { BaseRateHistoryRow } from './types';

/**
 * «To'lov shakli o'zgardi — lekin QANAQA qilib?»
 *
 * Bazada har yozuv faqat O'ZINI biladi («kunlik 100 000, 24-sentabrdan»),
 * ekranda esa savol boshqacha. Ilgari tarix FAQAT rahbarning tahrir
 * oynasida, xom ro'yxat bo'lib turardi: maosh TURI o'zgargani ham, yangi
 * tarif QAYSI KUNDAN ishlashi ham hech qayerda aytilmasdi.
 */
const row = (
  p: Partial<BaseRateHistoryRow> & { effectiveFrom: string },
): BaseRateHistoryRow => ({
  id: p.effectiveFrom,
  wageType: p.wageType ?? 'monthly',
  baseMonthly: p.baseMonthly ?? '0',
  dailyRate: p.dailyRate ?? '0',
  effectiveFrom: p.effectiveFrom,
  note: p.note ?? null,
  createdByName: p.createdByName ?? null,
  createdAt: p.createdAt ?? '2026-09-24T10:00:00.000Z',
});

describe('tarif tarixi — nimadan nimaga va qachondan', () => {
  const rows = [
    row({ effectiveFrom: '2026-09-24', wageType: 'daily', dailyRate: '100000' }),
    row({ effectiveFrom: '1970-01-01', wageType: 'monthly', baseMonthly: '3000000' }),
  ];

  it('qo‘shni yozuvlar SOLISHTIRILADI', () => {
    const [change] = describeRateChanges(rows);
    expect(change!.from).toEqual({ wageType: 'monthly', amount: 3_000_000 });
    expect(change!.to).toEqual({ wageType: 'daily', amount: 100_000 });
    expect(change!.effectiveFrom).toBe('2026-09-24');
    // Maosh TURI o'zgargan — faqat summa emas.
    expect(change!.amountOnly).toBe(false);
  });

  it('eng eski yozuv — solishtiradigan oldingi holat yo‘q', () => {
    const changes = describeRateChanges(rows);
    expect(changes[1]!.initial).toBe(true);
    expect(changes[1]!.from).toBe(null);
  });

  it('faqat SUMMA o‘zgarsa ajratib ko‘rsatiladi', () => {
    const only = describeRateChanges([
      row({ effectiveFrom: '2026-10-01', wageType: 'monthly', baseMonthly: '4000000' }),
      row({ effectiveFrom: '1970-01-01', wageType: 'monthly', baseMonthly: '3000000' }),
    ]);
    expect(only[0]!.amountOnly).toBe(true);
  });

  it('tartib kelishidan qat’i nazar bir xil natija', () => {
    expect(describeRateChanges([...rows].reverse())[0]!.effectiveFrom).toBe(
      '2026-09-24',
    );
  });

  it('AMALDAGI tarif qaysi kundan — kelajakdagisi sanalmaydi', () => {
    const withFuture = [
      row({ effectiveFrom: '2026-11-01', wageType: 'daily', dailyRate: '150000' }),
      ...rows,
    ];
    expect(currentRateSince(withFuture, '2026-09-30')).toBe('2026-09-24');
    // Kelajakdagi yozuv «amalda» bo'lib ko'rinsa, xodim bugun ko'proq
    // oladi deb o'ylardi.
    const up = upcomingRateChange(describeRateChanges(withFuture), '2026-09-30');
    expect(up?.effectiveFrom).toBe('2026-11-01');
  });

  it('KELAJAKDAGI tarif sarlavhada «amaldagi» bo‘lib ko‘rinmaydi', () => {
    // Reja qatori «24-sentabrdan kunlik» deb saqlangan zahoti `daily`
    // bo'ladi, 23-sentabrda esa hisob hali OYLIK bo'yicha ketadi —
    // karta «Kunlik 100 000» deb yolg'on sarlavha ko'rsatardi.
    const state = currentRateState(rows, '2026-09-23');
    expect(state).toEqual({ wageType: 'monthly', amount: 3_000_000 });
    // Ertasiga esa yangisi amalda.
    expect(currentRateState(rows, '2026-09-24')).toEqual({
      wageType: 'daily',
      amount: 100_000,
    });
  });

  it('«1970-01-01» SANA emas — «boshidan beri» belgisi', () => {
    expect(currentRateSince([rows[1]!], '2026-09-30')).toBe(null);
  });

  it('ekranlar shu mantiqdan o‘qiydi (bitta renderer)', () => {
    const block = readFileSync(
      join(__dirname, '..', '..', 'components', 'payroll', 'BaseRateHistoryBlock.tsx'),
      'utf8',
    );
    expect(block).toContain('describeRateChanges');
    const card = readFileSync(
      join(__dirname, '..', '..', 'pages', 'me', 'CompensationPlanCard.tsx'),
      'utf8',
    );
    // Karta: summa ostida «qachondan», pastda tarix bloki.
    expect(card).toContain('currentRateSince');
    // Sarlavha BUGUNGI holatni ko'rsatsin, rejadagi kelajakdagini emas.
    expect(card).toContain('currentRateState');
    expect(card).toContain('<BaseRateHistoryBlock');
    // Tahrir oynasi ham AYNAN o'sha blokni ishlatadi — ikki ko'rinish
    // ajralib ketmasin.
    const dialog = readFileSync(
      join(__dirname, '..', '..', 'components', 'payroll', 'CompensationPlanDialog.tsx'),
      'utf8',
    );
    expect(dialog).toContain('<BaseRateHistoryBlock');
    expect(dialog).not.toContain('compensationPlan.rateHistoryStart');
  });
});
