import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCustomerMessage } from './customer-message-rules';
import { parseComplaintOpen } from './complaint-open-rules';
import { directCommandOf } from './direct-command';
import { parseOfficeReport } from './office-report-rules';
import { parseAddressAsk } from './phone-ask';
import { WORK_BUTTONS } from './work-report';
import { parseStaffBroadcast } from './staff-broadcast-rules';

/**
 * «Nima so'rash mumkin?» namunasi bosilganda SERVER uni tushunsin — har tilda.
 * Aks holda namuna modelga tushib, karta chiqmaydi.
 */
const dir = join(__dirname, '../../../../../frontend/src/i18n/locales');
const ask = (locale: string, id: string, fill: string): string => {
  const src = readFileSync(join(dir, `${locale}.ts`), 'utf8');
  const at = src.indexOf(`        ${id}: {\n          ask: `);
  const m = /ask: (["'])(.*?)\1,\n/.exec(src.slice(at));
  if (at < 0 || !m) throw new Error(`${locale}: ${id} topilmadi`);
  return m[2].replace('___', fill);
};

describe.each(['uz-latn', 'uz-cyrl', 'ru', 'en'])('%s namunalari', (l) => {
  it('buyurtma ochish', () => {
    expect(directCommandOf(ask(l, 'actionOrder', 'Kamola'))?.kind).toBe(
      'create_order',
    );
  });
  it('mijozga xabar', () => {
    expect(parseCustomerMessage(ask(l, 'actionCustomer', '6'))).toMatchObject({
      orderRef: '6',
      text: expect.stringMatching(/10/),
    });
  });
  it('hammaga', () => {
    expect(parseStaffBroadcast(ask(l, 'actionGroup', ''))?.group).toBe('all');
  });
  it('shikoyat', () => {
    expect(parseComplaintOpen(ask(l, 'actionComplaint', '6'))).toMatchObject({
      orderRef: '6',
      reason: 'stain',
    });
  });
  it('idoraga', () => {
    expect(parseOfficeReport(ask(l, 'actionOffice', ''))).not.toBeNull();
  });
  it('manzil', () => {
    expect(parseAddressAsk(ask(l, 'orderAddress', '6'))?.orderRef).toBe('6');
  });
});

it('haydovchi tugmalari ekrandagi nom bilan bir xil', () => {
  for (const [locale, key] of [
    ['uz-latn', 'uz'],
    ['ru', 'ru'],
  ] as const) {
    const src = readFileSync(join(dir, `${locale}.ts`), 'utf8');
    for (const [id, name] of Object.entries(WORK_BUTTONS)) {
      expect(src).toContain(`${id}: '${name[key]}'`);
    }
  }
});
