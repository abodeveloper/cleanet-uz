import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { VehicleRulesDto } from './vehicle-tracking.controller';

/**
 * `PUT /vehicles/settings` global pipe bilan bir xil: noma'lum maydon
 * rad etiladi. «Mashina olish» (`assignment`) qo'shilganda DTO da yo'q edi —
 * saqlash `property assignment should not exist` bilan 400 qaytardi.
 */
const opts = { whitelist: true, forbidNonWhitelisted: true };

const payload = {
  afterHours: { enabled: false, from: '07:00', to: '21:00' },
  speedLimit: { enabled: true, kmh: 20 },
  returnToBase: { enabled: false, time: '21:00' },
  assignment: { presenceRadiusM: 300, requestTtlMin: 30 },
};

const errorsOf = (body: object) =>
  validateSync(plainToInstance(VehicleRulesDto, body), opts);

describe('VehicleRulesDto', () => {
  it('ekrandagi qoidalar, jumladan mashina olish, qabul qilinadi', () => {
    expect(errorsOf(payload)).toEqual([]);
  });

  it('eski mijoz assignment yubormasa ham o‘tadi', () => {
    const { assignment: _assignment, ...legacy } = payload;
    expect(errorsOf(legacy)).toEqual([]);
  });

  it('joy masofasi 0 (tekshirilmasin) o‘tadi, 1–99 va chegaradan tashqari muddat rad etiladi', () => {
    expect(errorsOf({ ...payload, assignment: { presenceRadiusM: 0, requestTtlMin: 10 } })).toEqual([]);
    const near = errorsOf({ ...payload, assignment: { presenceRadiusM: 50, requestTtlMin: 30 } });
    expect(JSON.stringify(near)).toContain('presenceRadiusM');
    const ttl = errorsOf({ ...payload, assignment: { presenceRadiusM: 300, requestTtlMin: 1 } });
    expect(JSON.stringify(ttl)).toContain('requestTtlMin');
  });
});
