import { readFileSync } from 'fs';
import { join } from 'path';
import {
  CLOSED_ORDER_STATUSES,
  OrderLifecycleStatus,
} from '../../common/enums';

/**
 * «Ochiq buyurtma» soni bosh sahifada, AI'da va ro'yxatda BIR xil bo'lsin.
 * Ochiq holatlar qo'lda sanalganda qadoqlash, qabul va ombor tushib qolgan:
 * bazada 13 ta, AI 11 ta, bosh sahifa 10 ta derdi (2026-12-25).
 */
const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('ochiq buyurtma — bitta qoida', () => {
  it('yopilgan — faqat yakunlangan va bekor qilingan', () => {
    expect([...CLOSED_ORDER_STATUSES].sort()).toEqual([
      OrderLifecycleStatus.CANCELLED,
      OrderLifecycleStatus.COMPLETED,
    ]);
  });
  it.each([
    ['./reports.service.ts', 'const pendingOrders ='],
    ['../orders/order-query.service.ts', 'async getPendingOrdersSummary'],
  ])('%s holatlarni qo‘lda sanamaydi', (file, anchor) => {
    const src = read(file);
    expect(src).toContain(anchor);
    expect(src).toContain('const closed = CLOSED_ORDER_STATUSES;');
    expect(src).not.toContain('const openStatuses = [');
  });
});
