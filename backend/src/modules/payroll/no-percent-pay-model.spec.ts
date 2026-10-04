import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Sex ishi (yuvuvchi, qadoqlovchi, joyida yuvuvchi) — FAQAT birlik tarifi.
 * «Narx ulushi» (foiz) modeli olib tashlangan: xodim haqi buyurtma narxiga
 * (chegirmaga) bog'liq bo'lmasin va tarif o'zgarishi tizimini chetlab
 * o'tmasin. Migratsiya `1792200000000-DropPercentPayModel` foizni tarifga
 * aylantirgan. Bu guard model tanlovi qaytib kelmasligini tekshiradi.
 *
 * Haydovchi/operator foizlari — boshqa tushuncha, ular qoladi. Eski ish
 * yozuvidagi `percent` ham o'qiladi (o'tgan oylar puli o'zgarmasin).
 */
describe('sex ishida foiz modeli yo‘q', () => {
  const root = join(__dirname, '../../../..');
  const read = (f: string) => readFileSync(join(root, f), 'utf8');

  it('DTO model va sex foizlarini qabul qilmaydi', () => {
    const dto = read('backend/src/modules/payroll/dto/payroll.dto.ts');
    for (const field of [
      'payModel',
      'washerPercent',
      'packagerPercent',
      'onSiteWasherPercent',
    ]) {
      expect(dto).not.toMatch(new RegExp(`\\b${field}[?!]?:`));
    }
  });

  it('yangi ish yozuviga foiz snapshot qilinmaydi', () => {
    const service = read('backend/src/modules/payroll/payroll.service.ts');
    const start = service.indexOf('snapshotWorkCompletionRates(');
    const body = service.slice(start, service.indexOf('\n  }\n', start));
    expect(body).toContain('percent: null');
    expect(service).not.toContain('resolveWorkPercent');
  });

  it('web va mobil ekranlarda model tanlovi yo‘q', () => {
    for (const f of [
      'frontend/src/components/payroll/PayrollRatesTab.tsx',
      'frontend/src/components/payroll/CompensationPlanDialog.tsx',
      'mobile/app/settings/payroll-rates.tsx',
    ]) {
      const src = read(f);
      expect(src).not.toMatch(
        /payModel|payrollSettings\.model\.|washerPercent/,
      );
    }
  });
});
