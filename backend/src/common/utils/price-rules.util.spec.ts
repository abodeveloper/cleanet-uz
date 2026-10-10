import * as fs from 'fs';
import * as path from 'path';
import { OrderLifecycleStatus, ServiceUnitType } from '../enums';
import {
  findDuplicateRule,
  resolvePriceRules,
  unconditionalOverrides,
  type PriceRuleItem,
} from './price-rules.util';

const GILAM = 'gilam';
const sqm = { unitType: ServiceUnitType.SQ_METER };

function item(area: string, extra: Partial<PriceRuleItem> = {}): PriceRuleItem {
  return {
    serviceId: GILAM,
    itemStatus: OrderLifecycleStatus.WASHING,
    area,
    quantity: 1,
    service: sqm,
    ...extra,
  };
}

/**
 * Shartli kelishilgan narx: «50 m² dan — 11 000». Shart buyurtmadagi
 * xizmatning JAMI o'lchovi bo'yicha va chegaraga yetgach BUTUN hajmga.
 */
describe('shartli kelishilgan narx', () => {
  const rules = [
    { serviceId: GILAM, unitPrice: '11000.00', minQuantity: '50.00' },
    { serviceId: GILAM, unitPrice: '10000.00', minQuantity: '100.00' },
  ];

  it('chegaraga yetmasa — amaldagi narx yo‘q (katalog narxi)', () => {
    expect(resolvePriceRules(rules, [item('20'), item('25')])).toBeNull();
  });

  it('jami o‘lchov bo‘yicha — bitta buyum bo‘yicha emas', () => {
    expect(resolvePriceRules(rules, [item('30'), item('25')])).toEqual([
      { serviceId: GILAM, unitPrice: '11000.00' },
    ]);
  });

  it('eng katta yetilgan pog‘ona tanlanadi', () => {
    expect(resolvePriceRules(rules, [item('60'), item('45')])).toEqual([
      { serviceId: GILAM, unitPrice: '10000.00' },
    ]);
  });

  it('bekor qilingan va sexga kelmagan buyum sanalmaydi, bizda yo‘qolgani sanaladi', () => {
    const cancelled = item('30', {
      itemStatus: OrderLifecycleStatus.CANCELLED,
    });
    const notArrived = item('30', {
      itemStatus: OrderLifecycleStatus.LOST,
      lostFromStatus: OrderLifecycleStatus.PENDING_INTAKE,
    });
    const lostInShop = item('30', {
      itemStatus: OrderLifecycleStatus.LOST,
      lostFromStatus: OrderLifecycleStatus.WASHING,
    });
    expect(
      resolvePriceRules(rules, [item('25'), cancelled, notArrived]),
    ).toBeNull();
    expect(resolvePriceRules(rules, [item('25'), lostInShop])).toEqual([
      { serviceId: GILAM, unitPrice: '11000.00' },
    ]);
  });

  it('shartsiz qoida har doim amal qiladi va faqat u muzlatiladi', () => {
    const mixed = [
      { serviceId: GILAM, unitPrice: '11500.00', minQuantity: null },
      ...rules,
    ];
    expect(resolvePriceRules(mixed, [item('10')])).toEqual([
      { serviceId: GILAM, unitPrice: '11500.00' },
    ]);
    expect(unconditionalOverrides(mixed)).toEqual([
      { serviceId: GILAM, unitPrice: '11500.00' },
    ]);
  });

  it('dona xizmatida soni sanaladi', () => {
    const piece = { unitType: ServiceUnitType.PIECE };
    const pieceRules = [
      { serviceId: 'parda', unitPrice: '40000.00', minQuantity: '5' },
    ];
    const parda = (quantity: number) => ({
      ...item('0', { serviceId: 'parda', service: piece }),
      quantity,
    });
    expect(resolvePriceRules(pieceRules, [parda(3), parda(2)])).toEqual([
      { serviceId: 'parda', unitPrice: '40000.00' },
    ]);
  });

  it('bir xil chegarali ikki qator — xato', () => {
    expect(findDuplicateRule([...rules, rules[0]])).toEqual(rules[0]);
    expect(findDuplicateRule(rules)).toBeNull();
  });

  it('buyumga shartli narx muzlatilmaydi', () => {
    // Muzlatish joylari faqat shartsiz qoidalarni oladi — aks holda hajm
    // chegaradan tushganda chegirma buyumda qolib ketardi.
    const dir = path.join(__dirname, '../../modules/orders');
    const offenders = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.service.ts'))
      .filter((f) =>
        /item\.unitPrice\s*=\s*resolveItemUnitPrice\([\s\S]{0,200}?servicePriceOverrides/.test(
          fs.readFileSync(path.join(dir, f), 'utf8'),
        ),
      );
    expect(offenders).toEqual([]);
  });
});
