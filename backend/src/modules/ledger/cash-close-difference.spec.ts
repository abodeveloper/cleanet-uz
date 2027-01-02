import { readFileSync } from 'fs';
import { join } from 'path';
import {
  LedgerAccount,
  LedgerEntryType,
  LedgerRefType,
} from '../../common/enums';
import type { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { cashCloseOccurredAt, LedgerService } from './ledger.service';

/**
 * Kassa farqi daftarga yoziladi. Ilgari farq faqat `cash_close_records`
 * da qolar, ertangi kun boshidagi qoldiq esa daftardan olinardi — kechagi
 * kamomad har kuni qaytadan «kamomad» bo'lib chiqaverardi.
 */
const record = (over: Partial<CashCloseRecord>): CashCloseRecord =>
  ({
    id: '11111111-1111-1111-1111-111111111111',
    businessDate: '2026-10-03',
    closedAt: new Date('2026-10-03T15:00:00Z'),
    difference: '0.00',
    note: null,
    ...over,
  }) as CashCloseRecord;

describe('Kassa farqi → daftar', () => {
  it('kamomad: Cr CASH, Dr CASH_OVER_SHORT', () => {
    const p = LedgerService.deriveFromCashClose(record({ difference: '-50000.00' }))!;
    expect(p.entryType).toBe(LedgerEntryType.CASH_DIFFERENCE);
    expect(p.refType).toBe(LedgerRefType.CASH_CLOSE);
    expect(p.lines).toEqual([
      { account: LedgerAccount.CASH_OVER_SHORT, debit: 50000 },
      { account: LedgerAccount.CASH, credit: 50000 },
    ]);
  });

  it('ortiqcha: Dr CASH, Cr CASH_OVER_SHORT', () => {
    const p = LedgerService.deriveFromCashClose(record({ difference: '12000.00' }))!;
    expect(p.lines).toEqual([
      { account: LedgerAccount.CASH, debit: 12000 },
      { account: LedgerAccount.CASH_OVER_SHORT, credit: 12000 },
    ]);
  });

  it('farqsiz yoki ochiq kun — yozuv yo‘q', () => {
    expect(LedgerService.deriveFromCashClose(record({ difference: '0.00' }))).toBeNull();
    expect(
      LedgerService.deriveFromCashClose(record({ difference: '-5000.00', closedAt: null })),
    ).toBeNull();
    expect(LedgerService.deriveFromCashClose(record({ difference: null }))).toBeNull();
  });

  it('vaqti — o‘sha biznes kunining oxiri (ertangi qoldiqqa kiradi, o‘zinikiga emas)', () => {
    // Toshkent 2026-10-03 23:59:59.999 = UTC 18:59:59.999
    expect(cashCloseOccurredAt('2026-10-03').toISOString()).toBe('2026-10-03T18:59:59.999Z');
    const p = LedgerService.deriveFromCashClose(
      // Ertasi kuni yopilgan bo'lsa ham — o'sha kunga.
      record({ difference: '-1000.00', closedAt: new Date('2026-10-04T06:00:00Z') }),
    )!;
    expect(p.occurredAt.toISOString()).toBe('2026-10-03T18:59:59.999Z');
  });

  it('yopish yozadi, qayta ochish teskari qiladi, rebuild tiklaydi', () => {
    const svc = readFileSync(join(__dirname, '../reports/cash-close.service.ts'), 'utf8');
    const save = svc.slice(svc.indexOf('async save('), svc.indexOf('async reopen('));
    expect(save).toContain('LedgerService.deriveFromCashClose(saved)');
    // Ikki kishi bir vaqtda yopsa farq ikki marta yozilmasin.
    expect(save).toContain('await this.lockPlace(manager, companyId, place.id);');
    // Qulf boshlang'ich pul bilan BITTA (`MoneyPlacesService.lockClose`).
    expect(svc).toContain('this.moneyPlaces.lockClose(manager, companyId, placeId)');
    const places = readFileSync(join(__dirname, 'money-places.service.ts'), 'utf8');
    expect(places.slice(places.indexOf('async lockClose('))).toContain('pg_advisory_xact_lock');
    expect(places).toContain('await this.lockClose(manager, companyId, place.id);');
    const reopen = svc.slice(svc.indexOf('async reopen('), svc.indexOf('private async build('));
    expect(reopen).toContain('LedgerRefType.CASH_CLOSE');
    expect(reopen).toContain('cashCloseOccurredAt(date)');

    const ledger = readFileSync(join(__dirname, 'ledger.service.ts'), 'utf8');
    const rebuild = ledger.slice(ledger.indexOf('async rebuild('));
    expect(rebuild).toContain('LedgerService.deriveFromCashClose(c)');
  });
});
