import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { closeDaysSummary, closeDayVerdict } from './close-day-verdict';

const row = (o: Partial<Parameters<typeof closeDayVerdict>[0]>) => ({
  status: 'closed' as const,
  difference: '0.00',
  remaining: null,
  penaltyTotal: '0.00',
  ...o,
});

/**
 * «Yopilgan kunlar» — har kun bitta HUKM. Ro'yxat «diqqat kerak» kunlarni
 * shu funksiya bo'yicha ajratadi; xato bo'lsa hal qilingan kamomad abadiy
 * qizil turadi yoki haqiqiy kamomad «joyida» bo'lib ko'rinadi.
 */
describe('yopilgan kun hukmi', () => {
  it('mos yopilgan kun — diqqat kerak emas', () => {
    expect(closeDayVerdict(row({}))).toMatchObject({ kind: 'ok', attention: false });
  });

  it('yopilmagan kun — har doim diqqat', () => {
    expect(closeDayVerdict(row({ status: 'unclosed', difference: null }))).toMatchObject({
      kind: 'unclosed',
      attention: true,
    });
  });

  it('kamomad: hal qilinmagan → diqqat; izohlangan yoki undirilgan → yo‘q', () => {
    expect(closeDayVerdict(row({ difference: '-50000', remaining: '-50000' }))).toMatchObject({
      kind: 'shortage', state: 'open', amount: 50000, unresolved: 50000, attention: true,
    });
    expect(closeDayVerdict(row({ difference: '-30000', remaining: '0' }))).toMatchObject({
      state: 'explained', attention: false,
    });
    expect(
      closeDayVerdict(row({ difference: '-30000', remaining: '-30000', penaltyTotal: '30000' })),
    ).toMatchObject({ state: 'penalized', attention: false });
    // Qisman undirilgan — qolgani hali ochiq.
    expect(
      closeDayVerdict(row({ difference: '-50000', remaining: '-50000', penaltyTotal: '20000' })),
    ).toMatchObject({ state: 'open', unresolved: 30000, attention: true });
  });

  it('ortiqcha: izohlanmagan → diqqat; `remaining` yo‘q eski yozuvda farqning o‘zi', () => {
    expect(closeDayVerdict(row({ difference: '20000' }))).toMatchObject({
      kind: 'surplus', state: 'open', unresolved: 20000, attention: true,
    });
    expect(closeDayVerdict(row({ difference: '20000', remaining: '0' }))).toMatchObject({
      attention: false,
    });
  });

  it('davr xulosasi faqat HAL QILINMAGANINI sanaydi', () => {
    const s = closeDaysSummary([
      row({}),
      row({ difference: '-50000', remaining: '-50000' }),
      row({ difference: '-30000', remaining: '0' }),
      row({ status: 'unclosed', difference: null }),
    ]);
    expect(s).toMatchObject({
      total: 4, attention: 2, okDays: 1, unclosedDays: 1, openShortage: 50000, openShortageDays: 1,
    });
  });
});

/**
 * Ekranlar XULOSANI so'z bilan aytadi, raqam ustunlarini emas — foydalanuvchi
 * eski jadvalni «hech narsaga tushunmayapman» degan. Web va mobil BIR XIL
 * hukmni ishlatadi.
 */
describe('yopilgan kunlar ekranlari', () => {
  const read = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8');
  const web = read('../../components/finance/CashCloseHistory.tsx');
  const mobile = read('../../../../mobile/app/finance/closed-days.tsx');

  it('web va mobil hukmni ulashilgan funksiyadan oladi', () => {
    for (const src of [web, mobile]) {
      expect(src).toContain('closeDayVerdict(');
      expect(src).toContain('closeDaysSummary(');
      // Har kun bitta gap bilan; «Diqqat kerak» ko'rinishi bor.
      expect(src).toContain('finance.cashClose.history.row.');
      expect(src).toContain("'attention'");
    }
  });

  it('uch pul ustunli jadval qaytib kelmagan', () => {
    expect(web).not.toContain('<TableHead');
    expect(mobile).not.toContain('history.col.expected');
  });

  it('mobilda kun bosilsa O‘SHA kun ochiladi', () => {
    expect(mobile).toContain('/finance/cash-close?date=');
    expect(read('../../../../mobile/app/finance/cash-close.tsx')).toContain(
      'useLocalSearchParams<{ date?: string; placeId?: string }>()',
    );
  });

  it('kunni yopa olmaydigan odamga «Kunni yopish» taklif qilinmaydi', () => {
    const card = read('../../components/finance/TodayCashCard.tsx');
    expect(card).toContain("t('cashboxes.today.notClosedWatch')");
    expect(card).toContain("closed || !canAct ? t('cashboxes.today.open')");
  });
});

/**
 * Bitta qutida bir nechta kassir yonma-yon ishlagan kun: kamomad kunni
 * YOPGAN odamga qotirilmaydi — rahbar kimga va qancha yozishni tanlaydi.
 */
describe('kamomad javobgarligi — umumiy qutida', () => {
  const page = readFileSync(resolve(__dirname, '../../pages/finance/CashClosePage.tsx'), 'utf8');

  it('o‘sha kuni ishlagan kassirlar ro‘yxatidan tanlanadi', () => {
    expect(page).toContain('const sharedDay = penaltyStaff.length > 1;');
    expect(page).toContain('staffOptions: penaltyStaff');
    expect(page).toContain('finance.cashClose.shortageShared');
  });
});
