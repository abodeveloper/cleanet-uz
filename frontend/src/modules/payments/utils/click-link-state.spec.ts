import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clickLinkBlocksCollection,
  clickLinkLabelKey,
} from './click-link-state';

const root = resolve(__dirname, '../../../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('Ochiq Click havolasi — ekranda rost holat', () => {
  it('faqat hozir to‘lanayotgan havola yakunlashni qulflaydi', () => {
    expect(clickLinkBlocksCollection({ inProgress: true })).toBe(true);
    // Mijoz botda bosib to'lamagan havola — qulf YO'Q.
    expect(clickLinkBlocksCollection({ byCustomer: true })).toBe(false);
    expect(clickLinkBlocksCollection({})).toBe(false);
    expect(clickLinkBlocksCollection(null)).toBe(false);
  });

  it('sarlavha kim ochganini va to‘lanayotganini aytadi', () => {
    expect(clickLinkLabelKey({ inProgress: true }, false)).toBe(
      'tasks.driver.onlineClickInProgress',
    );
    expect(clickLinkLabelKey({ byCustomer: true }, false)).toBe(
      'tasks.driver.onlinePaymentOpenedByCustomer',
    );
    expect(clickLinkLabelKey({}, false)).toBe(
      'tasks.driver.onlinePaymentPending',
    );
    expect(clickLinkLabelKey({}, true)).toBe(
      'tasks.driver.onlineAdvancePending',
    );
  });

  it('web va mobil yakunlash oynasi qulfni SHU funksiyadan oladi', () => {
    // Ilgari `clickPending` (havola bor-yo'qligi) qulflardi va mijoz botda
    // ochib qo'ygan havola haydovchining naqd olishini to'sib qo'yardi.
    for (const file of [
      'frontend/src/components/orders/PaymentCollectFields.tsx',
      'mobile/src/features/payments/PaymentSheet.tsx',
    ]) {
      const src = read(file);
      const wait = src.slice(src.indexOf('const waitForClick ='));
      const expr = wait.slice(0, wait.indexOf(';'));
      expect(expr, file).toContain('clickLinkBlocksCollection(');
      expect(expr, file).not.toContain('clickPending');
    }
  });

  it('matnlar to‘rtala tilda bor', () => {
    for (const loc of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = read(`frontend/src/i18n/locales/${loc}.ts`);
      for (const key of [
        'onlinePaymentOpenedByCustomer:',
        'onlineClickInProgress:',
        'openClickHint:',
      ]) {
        expect(src, `${loc} ${key}`).toContain(key);
      }
    }
  });
});
