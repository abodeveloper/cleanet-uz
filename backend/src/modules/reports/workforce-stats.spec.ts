import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Xodim statistikasi — rol bo'yicha bir manba qoidalari (manba guard).
 */
describe('xodim statistikasi', () => {
  const src = readFileSync(join(__dirname, 'reports.service.ts'), 'utf8');

  it('oldingi davr 0 bo‘lsa foiz yo‘q («+100%» emas)', () => {
    const fn = src.slice(src.indexOf('  private growth('), src.indexOf('  private growth(') + 600);
    expect(fn).toContain('if (previous === 0) return null;');
    expect(fn).not.toContain('return 100;');
  });

  it('haydovchi sonlari va foizlari — safar sanasi bo‘yicha (scorecard)', () => {
    expect(src).toContain('pickupCount = scorecard.pickups;');
    expect(src).toContain('deliveryCount = scorecard.deliveries;');
    expect(src).toContain('pickupCountGrowth = this.growth(scorecard.pickups, prevScorecard.pickups);');
  });

  it('sexda qilingan HAR ish sanaladi — lavozim ishi bo‘lmasa ham', () => {
    expect(src).toContain("if (workshopRole || role === 'manager') {");
    // Yuvuvchining qadoqlashi va dazmoli boshqa rol bilan yoziladi.
    expect(src).not.toContain('w.role = :role');
    expect(src).toContain('rewashMap.get(u.id)');
    expect(src).toContain('measureMap.get(u.id)');
  });

  it('sex ishi — ish TUGAGAN kun bo‘yicha (buyurtma yopilishi emas)', () => {
    const detail = src.slice(
      src.indexOf('  async getWorkforceDetail('),
      src.indexOf('  private buildDailyMeasureByService('),
    );
    expect(detail).toContain("w.completed_at BETWEEN :from AND :to");
  });
});
