import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Hisob tarixidagi mukofot/jarima qatori — tafsiloti bilan.
 *
 * Ilgari qayta yuvish jarimasi qatorida faqat izoh turardi va u yonidagi
 * belgini takrorlardi («Qayta yuvish — ish haqi qaytarildi» ikki marta):
 * qaysi gilam, qachon yuvilgan, kim qaytargan, nega va summa qanday
 * chiqqani ko'rinmasdi. Backend `adjustmentDetails` qatorga `detail`
 * qo'shadi, web `AdjustmentRowPanel` da, mobil meta qatorlarida chizadi.
 */
const read = (p: string) => readFileSync(resolve(__dirname, p), 'utf8');
const view = read('../../components/payroll/AccountStatementView.tsx');
const panel = read('../../components/payroll/AdjustmentRowPanel.tsx');
const mobile = read('../../../../mobile/src/features/payroll/AccountStatementList.tsx');
const backend = read('../../../../backend/src/modules/payroll/payroll.service.ts');

const LOCALES = ['uz-latn', 'uz-cyrl', 'ru', 'en'];
const REWASH_KEYS = [
  'byClient',
  'byWorkshop',
  'item',
  'work',
  'workedAt',
  'workedAtSub',
  'returnedAt',
  'reason',
  'formula',
  'formulaShared',
  'paybackNote',
  'penaltyNote',
  'penaltyNoteClient',
];

describe('hisob qatori tafsiloti — qayta yuvish va boshqa yozuvlar', () => {
  it('backend ko‘chirma qatoriga detail qo‘shadi', () => {
    expect(backend).toMatch(/private async adjustmentDetails\(/);
    expect(backend).toMatch(/detail: detailByAdj\.get\(a\.id\)/);
    // Ikkala tizim jarimasi ham ish yozuvi orqali topiladi.
    expect(backend).toMatch(/penaltyAdjustmentId/);
    expect(backend).toMatch(/payReversalAdjustmentId/);
  });

  it('web qatori panelni chizadi, izoh belgini takrorlamaydi', () => {
    expect(view).toMatch(/<AdjustmentRowPanel/);
    expect(view).toMatch(/row\.detail\?\.rewash/);
    // Qayta yuvish qatorida izoh (belgi takrori) yig'ma matnga tushmaydi.
    expect(view).toMatch(/noteSummary: false/);
    expect(panel).toMatch(/payroll\.statement\.rewash\.formula/);
  });

  it('mobil ham tafsilotni ko‘rsatadi', () => {
    expect(mobile).toMatch(/detail\?\.rewash|detail\.rewash/);
    expect(mobile).toMatch(/payroll\.statement\.rewash\./);
  });

  it.each(LOCALES)('%s: barcha matnlar bor', (loc) => {
    const src = read(`../../i18n/locales/${loc}.ts`);
    const block = src.slice(src.indexOf('rewash: {', src.indexOf('statement: {')));
    for (const k of REWASH_KEYS) expect(block, `${loc}: ${k}`).toMatch(new RegExp(`\\b${k}:`));
    expect(src).toMatch(/recordedBy:/);
    expect(src).toMatch(/lossCaseOpen:/);
  });
});
