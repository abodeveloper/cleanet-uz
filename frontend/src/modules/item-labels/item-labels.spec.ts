import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// Yuqorida import: to'rt til fayli bilan 1–5 s yuklanadi, test ichida vaqt chegarasiga urilardi.
import { orderSummaryDocument } from '@/lib/print-item-labels';

const src = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('yorliq', () => {
  it('QR ichida faqat kod', () => {
    expect(src('lib/print-item-labels.tsx')).toContain('value={label.code}');
  });

  it('bosqich tugmalari skanerdan o‘tadi', () => {
    for (const file of [
      'pages/tasks/QueueItemCard.tsx',
      'pages/tasks/WarehouseCards.tsx',
      'pages/tasks/OperatorReadyCard.tsx',
      'pages/tasks/DriverTaskCard.tsx',
      'pages/tasks/DriverStopCompactPrimary.tsx',
      'pages/workshop/line/OfficeBoard.tsx',
    ]) {
      expect(src(file)).toContain('labelGate.guard');
      expect(src(file)).toContain('{labelGate.gate}');
    }
  });

  it('qabul kartasi ro‘yxatni chizadi va tugmani to‘sadi', () => {
    const card = src('pages/tasks/IntakeCards.tsx');
    expect(card).toContain('<ItemLabelChecklist');
    expect(card).toContain('labelsBlocked');
  });

  // Qabulda skaner o'zi YOZMAYDI: avval buyum kartasi, keyin «Ha, shu buyum».
  // To'g'ridan-to'g'ri `useLabelScan` qaytsa kod o'qilishi bilan gilam qabul
  // qilinib, yorliq boshqa gilamga yopishgani ushlanmasdi.
  it('qabulda kod o‘qilgach buyum kartasi va tasdiq', () => {
    const list = src('components/item-labels/ItemLabelChecklist.tsx');
    expect(list).toContain('useIntakeReview(orderId)');
    expect(list).not.toContain('useLabelScan(');
    const review = src('components/item-labels/use-intake-review.ts');
    expect(review).toContain('itemLabelsApi.intakeCheck');
    expect(review).toContain('itemLabelsApi.intakeMismatch');
  });

  // Bosqich skaneri: avval tekshiruv (yozmaydi), mos bo'lsa isbot va
  // «Bekor qilish»; muammoda skaner to'xtaydi (ScanStopCard).
  it('bosqich skaneri tekshiradi, to‘xtaydi va bekor qila oladi', () => {
    const gate = src('components/item-labels/useLabelGate.tsx');
    expect(gate).toContain('itemLabelsApi.proofCheck');
    expect(gate).toContain('itemLabelsApi.proofUndo');
    expect(gate).toContain('<ScanStopCard');
    expect(gate).toContain('paused={!!stop}');
    // Oldingi urinish isboti hisobga olinmaydi — har amal oldidan yangi skaner.
    expect(gate).not.toContain('proofSteps.includes');
  });

  it('o‘lcham yorliq va skaner kartasida bitta funksiyadan', async () => {
    expect(src('lib/print-item-labels.tsx')).toContain("from '@/modules/item-labels/item-measure'");
    const { itemMeasure } = await import('./item-measure');
    const t = (k: string, p?: Record<string, string | number>) => `${k}:${p?.n}`;
    const base = { quantity: 1, area: '6', width: '2', length: '3' };
    expect(itemMeasure({ ...base, unitType: 'sq_meter' }, t)).toBe('2 × 3 = 6 m²');
    expect(itemMeasure({ ...base, unitType: 'piece', quantity: 2 }, t)).toBe('itemLabels.pieces:2');
  });
});

describe('itemNameFromService — yorliqda xizmat emas, buyum', () => {
  it('oxiridagi amal so\'zini olib tashlaydi', async () => {
    const { itemNameFromService } = await import('./item-name');
    expect(itemNameFromService('Gilam yuvish')).toBe('Gilam');
    expect(itemNameFromService("ko'rpa yuvish")).toBe("Ko'rpa");
    expect(itemNameFromService('Divan quruq tozalash')).toBe('Divan');
    expect(itemNameFromService('Parda')).toBe('Parda');
    expect(itemNameFromService('Yuvish')).toBe('Yuvish');
    expect(itemNameFromService(null)).toBeNull();
  });
});

describe('yorliq kodi shakli — backend bilan bir xil', () => {
  it('alifbo va uzunlik mos, begona QR tanilmaydi', async () => {
    const back = src('../../backend/src/modules/orders/item-label-rules.ts');
    const { LABEL_CODE_ALPHABET, LABEL_CODE_LENGTH, isLabelCode } = await import('./label-code');
    expect(back).toContain(`LABEL_CODE_ALPHABET = '${LABEL_CODE_ALPHABET}'`);
    expect(back).toContain(`LABEL_CODE_LENGTH = ${LABEL_CODE_LENGTH}`);
    expect(isLabelCode('k7m4qx')).toBe(true);
    expect(isLabelCode('https://t.me/cleanet')).toBe(false);
    expect(isLabelCode('WIFI:S:Sex;T:WPA;P:1234;;')).toBe(false);
  });
});

describe('chek — qo‘shimcha ishlar alohida qatorda', () => {
  const summary = (works: number) => ({
    companyName: null, companyLogoUrl: null, orderNumber: 1, customerName: null, itemCount: 1,
    lines: [{ name: 'Gilam', unitType: 'sq_meter' as const, count: 1, total: 180000, rows: [{ count: 1, measure: 12, unitPrice: 15000, total: 180000 }] }],
    works: Array.from({ length: works }, (_, i) => ({ name: `Ish ${i}`, unitType: 'sq_meter' as const, measure: 12, price: 1000, total: 12000 })),
    subtotal: 204000, discounts: [{ kind: 'percent' as const, percent: 10, amount: 18000, washOnly: true }],
    total: 186000, paid: 0, paidMethods: [], remaining: 186000,
  });
  it('har ish o‘z summasi bilan, chegirma «yuvishdan»; ko‘pi bitta qatorga yig‘iladi', () => {
    const two = orderSummaryDocument(summary(2), 'uz-Latn');
    expect(two).toContain('Ish 0 · 12 m² × 1 000');
    expect(two).toContain('(yuvishdan)');
    const many = orderSummaryDocument(summary(5), 'uz-Latn');
    expect(many).not.toContain('Ish 0');
    expect(many).toContain('60 000');
  });
});
