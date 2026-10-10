import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { describePriceRules } from './price-rules';
import { z } from 'zod';
import {
  percentFromPrice,
  priceFromPercent,
  ruleRowsFromOrder,
  servicePriceRuleRowSchema,
  validateServicePriceFields,
} from '../lib/discount-form';
import { buildDiscountPayload } from '../lib/discount-payload';

const gilam = (area: string, extra: Record<string, unknown> = {}) => ({
  serviceId: 'g',
  itemStatus: 'washing',
  area,
  service: { unitType: 'sq_meter' },
  ...extra,
});

/**
 * Shartli kelishilgan narx — ekran holati backend `price-rules.util.ts`
 * bilan BIR XIL qoida: jami o'lchov, eng katta yetilgan pog'ona,
 * bekor qilingan / kelmagan sanalmaydi, bizda yo'qolgani sanaladi.
 */
describe('shartli kelishilgan narx — holat', () => {
  const rules = [
    { serviceId: 'g', unitPrice: '11000.00', minQuantity: '50.00' },
    { serviceId: 'g', unitPrice: '10000.00', minQuantity: '100.00' },
  ];

  it('chegaragacha — hech biri amalda emas, jami o‘lchov ko‘rinadi', () => {
    const states = describePriceRules(rules, [gilam('20'), gilam('12')]);
    expect(states.map((s) => [s.threshold, s.active, s.volume])).toEqual([
      [50, false, 32],
      [100, false, 32],
    ]);
  });

  it('faqat eng katta yetilgan pog‘ona amalda', () => {
    const states = describePriceRules(rules, [gilam('60'), gilam('45')]);
    expect(states.map((s) => s.active)).toEqual([false, true]);
  });

  it('bekor qilingan / kelmagan sanalmaydi, bizda yo‘qolgani sanaladi', () => {
    const items = [
      gilam('30'),
      gilam('30', { itemStatus: 'cancelled' }),
      gilam('30', { itemStatus: 'lost', lostFromStatus: 'pending_intake' }),
    ];
    expect(describePriceRules(rules, items)[0].active).toBe(false);
    items.push(gilam('30', { itemStatus: 'lost', lostFromStatus: 'washing' }));
    expect(describePriceRules(rules, items)[0].active).toBe(true);
  });

  it('foiz faqat kiritish usuli — so‘m saqlanadi', () => {
    expect(priceFromPercent('12000', '10')).toBe('10800');
    expect(percentFromPrice('12000', '10800')).toBe('10');
  });

  it('shart payloadga ketadi, bo‘sh shart — null', () => {
    const payload = buildDiscountPayload({
      discountEnabled: false,
      servicePriceEnabled: true,
      discountPercent: '',
      discountAmount: '',
      servicePriceOverrides: [
        { serviceId: 'g', unitPrice: '11000', minQuantity: '50' },
        { serviceId: 'p', unitPrice: '9000', minQuantity: '' },
      ],
    });
    expect(payload.servicePriceOverrides).toEqual([
      { serviceId: 'g', unitPrice: 11000, minQuantity: 50 },
      { serviceId: 'p', unitPrice: 9000, minQuantity: null },
    ]);
  });

  it('tahrir formasi QOIDANI o‘qiydi, amaldagi narxni emas', () => {
    // Amaldagisi bo'sh (chegaraga yetmagan), qoida bor — forma qoidani
    // ko'rsatmasa saqlashda kelishuv o'chib ketardi.
    expect(
      ruleRowsFromOrder({ servicePriceRules: rules, servicePriceOverrides: null }),
    ).toEqual([
      { serviceId: 'g', unitPrice: '11000.00', minQuantity: '50', conditional: true },
      { serviceId: 'g', unitPrice: '10000.00', minQuantity: '100', conditional: true },
    ]);
    const root = path.resolve(__dirname, '../../../..');
    const sources = [
      'src/components/orders/OrderAdminEditDialog.tsx',
      '../mobile/src/features/orders/OrderActionsSheet.tsx',
    ];
    for (const rel of sources) {
      const src = fs.readFileSync(path.join(root, rel), 'utf8');
      expect(src, rel).toContain('ruleRowsFromOrder(order)');
    }
  });

  it('switch yoqilgan-u hajm bo‘sh — saqlanmaydi (jimgina «har doim» bo‘lmasin)', () => {
    const schema = z
      .object({
        servicePriceEnabled: z.boolean(),
        servicePriceOverrides: z.array(servicePriceRuleRowSchema),
      })
      .superRefine(validateServicePriceFields);
    const row = { serviceId: 'g', unitPrice: '12000', minQuantity: '' };
    const bad = schema.safeParse({
      servicePriceEnabled: true,
      servicePriceOverrides: [{ ...row, conditional: true }],
    });
    expect(bad.success).toBe(false);
    expect(
      schema.safeParse({
        servicePriceEnabled: true,
        servicePriceOverrides: [{ ...row, conditional: false }],
      }).success,
    ).toBe(true);
  });

  it('switch o‘chiq bo‘lsa maydonda qolgan son shart bo‘lib ketmaydi', () => {
    const payload = buildDiscountPayload({
      discountEnabled: false,
      servicePriceEnabled: true,
      discountPercent: '',
      discountAmount: '',
      servicePriceOverrides: [
        { serviceId: 'g', unitPrice: '11000', minQuantity: '50', conditional: false },
      ],
    });
    expect(payload.servicePriceOverrides[0].minQuantity).toBeNull();
  });
});
