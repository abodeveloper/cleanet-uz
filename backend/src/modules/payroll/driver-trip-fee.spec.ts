import { readFileSync } from 'fs';
import { join } from 'path';
import {
  PLAN_RATE_FIELDS,
  SETTINGS_RATE_FIELDS,
} from './rate-change/rate-change-rules';
import { rateDiffLabelUz } from './rate-change/rate-change-text';

/**
 * Haydovchining SAFAR summasi — safar KUNI yoziladi (`docs/agents/payroll/work-pay.md`).
 *
 * Foiz buyurtma summasidan va faqat yakunlanganda; safar summasi esa
 * bajarilgan harakat uchun: olib kelib topshirgan / yetkazgan payt, buyurtma
 * keyin bekor qilinsa ham. Bu guard shu qoidaning to'rt bo'g'inini tutadi.
 */
describe('haydovchi safar summasi', () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
  const service = read('payroll.service.ts');
  const block = (name: string) => {
    const start = service.indexOf(`private async ${name}(`);
    expect(start).toBeGreaterThan(0);
    const end = service.indexOf('\n  private async ', start + 10);
    return service.slice(start, end);
  };

  it('safar kuni bo‘yicha, holatdan qat’i nazar (bekor qilingan ham)', () => {
    const fees = block('addDriverTripFees');
    expect(fees).toContain("atKey: 'pickedUpAt'");
    expect(fees).toContain("atKey: 'deliveredAt'");
    // Holat filtri qo'yilsa bekor qilingan buyurtmadagi safar yo'qolardi.
    expect(fees).not.toContain('status:');
    expect(fees).not.toContain('completedAt');
    // Foiz hisobidan chaqiriladi — yopish, hisob va preview bitta yo'ldan.
    expect(block('addDriverVariable')).toContain('this.addDriverTripFees(');
  });

  it('muhr foizdan ALOHIDA — ikki marta to‘lanmaydi', () => {
    const fees = block('addDriverTripFees');
    expect(fees).toContain("sealKey: 'pickupFeePayrollId'");
    expect(fees).toContain("sealKey: 'deliveryFeePayrollId'");
    expect(service).toContain('{ pickupFeePayrollId: payroll.id }');
    expect(service).toContain('{ deliveryFeePayrollId: payroll.id }');
  });

  it('summa safar paytida buyurtmaga muzlatiladi va saqlanadi', () => {
    // Muzlagani qayta yozilmaydi.
    expect(service).toContain('if (order.driverPickupFee == null)');
    expect(service).toContain('if (order.driverDeliveryFee == null)');
    const intake = read('../orders/order-intake.service.ts');
    const delivery = read('../orders/order-delivery.service.ts');
    expect(intake).toContain('driverPickupFee: order.driverPickupFee');
    expect(delivery).toContain('driverDeliveryFee: order.driverDeliveryFee');
  });

  it('tarif — «qachondan» qoidasiga bo‘ysunadi va so‘mda yoziladi', () => {
    for (const field of ['driverPickupFee', 'driverDeliveryFee'] as const) {
      expect(SETTINGS_RATE_FIELDS).toContain(field);
      expect(PLAN_RATE_FIELDS).toContain(field);
    }
    const label = rateDiffLabelUz({
      key: 'driverPickupFee',
      field: 'driverPickupFee',
      from: 10_000,
      to: 15_000,
    });
    expect(label).toContain('Olib kelish safari uchun');
    expect(label).not.toContain('%');
  });

  it('migratsiya bor', () => {
    const mig = read('../../migrations/1792280000000-DriverTripFee.ts');
    for (const col of [
      'driver_pickup_fee',
      'driver_delivery_fee',
      'pickup_fee_payroll_id',
      'delivery_fee_payroll_id',
    ]) {
      expect(mig).toContain(col);
    }
  });
});
