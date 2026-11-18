import { RHYTHM_MIN_ORDERS } from '../../modules/ai-assistant/health/customer-health-rules';
import { REGULAR_MIN_COMPLETED } from './customer-stage.util';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('odam bosqichi', () => {
  it('«Doimiy» chegarasi «Tahlil» dagi doimiy mijoz bilan bir xil', () => {
    expect(REGULAR_MIN_COMPLETED).toBe(RHYTHM_MIN_ORDERS);
  });

  it('«Yangi mijozlar» bazaga yozilgan sana bilan EMAS, birinchi buyurtma bilan sanaladi', () => {
    const read = (p: string) =>
      readFileSync(join(__dirname, '../..', p), 'utf8');
    const stats = read(
      'modules/ai-assistant/analytics/business-stats.service.ts',
    );
    const reports = read('modules/reports/reports.service.ts');
    expect(stats).toContain('FIRST_ORDER_SQL');
    expect(stats).not.toMatch(
      /FROM customers c\s+WHERE c\.company_id = \$1 AND c\.created_at/,
    );
    expect(reports).toContain('countNewCustomers');
    expect(reports).not.toMatch(
      /customerRepo\.count\(\{\s*where: \{ companyId, createdAt/,
    );
  });
});
