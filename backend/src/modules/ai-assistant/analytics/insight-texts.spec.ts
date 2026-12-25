import { emptyDay, summarizePeriod } from './business-stats-rules';
import {
  formatAnomalies,
  formatForecast,
  formatKpiTrend,
} from './insight-texts';

const summary = summarizePeriod([
  {
    ...emptyDay('2026-10-01'),
    revenue: 1_000_000,
    expenses: 400_000,
    ordersCreated: 10,
  },
]);
const range = { from: '2026-10-01', to: '2026-10-30' };

describe('AI tool matnlari', () => {
  it('menejerga tushum va chiqim aytilmaydi', () => {
    const owner = formatKpiTrend(summary, summary, range, range, true);
    const manager = formatKpiTrend(summary, summary, range, range, false);
    expect(owner).toContain('Tushum');
    // Lavozimga yopiqligi aytiladi, lekin birorta summa chiqmaydi (chek ham).
    expect(manager).toContain('YOPIQ');
    expect(manager).not.toMatch(/so‘m|O‘rtacha chek:|Tushum:/);
  });

  it('noma’lum foiz — «ma’lumot kam», o‘ylab topilmaydi', () => {
    expect(formatKpiTrend(summary, summary, range, range, false)).toContain(
      'Muddatida tayyorlangan: ma’lumot kam',
    );
  });

  it('prognoz yo‘q — modelga raqam aytmaslik buyuriladi', () => {
    expect(
      formatForecast({ historyDays: 20, minDays: 56, metrics: [] }),
    ).toContain('Taxmin raqam aytmang');
  });

  it('g‘ayrioddiy kun yo‘q — buni aniq aytadi', () => {
    expect(formatAnomalies([], 7)).toContain('topilmadi');
  });
});
