import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LABEL_CODE_ALPHABET,
  LABEL_CODE_LENGTH,
  canReprintFreely,
  labelScanProblem,
  generateLabelCode,
  hasLabelProof,
  proofStepForStatus,
  intakeLabelGap,
  isLabelEntryLocked,
  pickupLabelGap,
  isLabelCodeShape,
  normalizeLabelCode,
} from './item-label-rules';

import { OrderLifecycleStatus } from '../../common/enums';

describe('buyum yorlig‘i qoidalari', () => {
  it('kod short_id shaklida emas va adashtiriladigan belgisiz', () => {
    for (const bad of ['O', '0', 'I', '1', 'L', '-']) {
      expect(LABEL_CODE_ALPHABET).not.toContain(bad);
    }
    const code = generateLabelCode();
    expect(code).toHaveLength(LABEL_CODE_LENGTH);
    expect(isLabelCodeShape(code)).toBe(true);
    expect(isLabelCodeShape('1055-1')).toBe(false);
  });

  it('qo‘lda yozilgan kod tozalanadi', () => {
    expect(normalizeLabelCode(' k7m-4qx ')).toBe('K7M4QX');
  });

  it('qayta chop etish faqat birinchi qabulda erkin', () => {
    expect(canReprintFreely({ firstIntake: true, scanned: false })).toBe(true);
    expect(canReprintFreely({ firstIntake: true, scanned: true })).toBe(false);
    expect(canReprintFreely({ firstIntake: false, scanned: false })).toBe(false);
  });

  it('chiqib ketgan gilam skanerlanmaydi', () => {
    expect(labelScanProblem(OrderLifecycleStatus.LOST)).toContain('Kelmadi');
    expect(labelScanProblem(OrderLifecycleStatus.CANCELLED)).toContain('bekor');
    expect(labelScanProblem(OrderLifecycleStatus.QUEUED)).toContain('kutmayapti');
    expect(labelScanProblem(OrderLifecycleStatus.PENDING_INTAKE)).toBeNull();
  });

  it('xato kod chegarasi korxonaniki, 0 — o‘chiq', () => {
    expect(isLabelEntryLocked(10, 10)).toBe(true);
    expect(isLabelEntryLocked(9, 10)).toBe(false);
    expect(isLabelEntryLocked(500, 0)).toBe(false);
  });

  it('mashinaga olishda har buyum yorlig‘i chop etilgan yoki printer xatosi bilan', () => {
    const at = new Date();
    expect(
      pickupLabelGap([
        { labelPrintedAt: at, labelSkippedAt: null },
        { labelPrintedAt: null, labelSkippedAt: at },
        { labelPrintedAt: null, labelSkippedAt: null },
      ]),
    ).toBe(1);
  });

  it('bosqich isboti aynan shu bosqich uchun va eskirmagan', () => {
    const now = new Date('2026-11-02T10:00:00Z');
    const at = '2026-11-02T09:50:00Z';
    const old = '2026-11-02T09:30:00Z';
    expect(hasLabelProof({ labelProofs: { pack_start: at } }, 'pack_start', 'umid', now)).toBe(true);
    expect(hasLabelProof({ labelProofs: { wash_start: at } }, 'pack_start', 'umid', now)).toBe(false);
    expect(hasLabelProof({ labelProofs: { pack_start: old } }, 'pack_start', 'umid', now)).toBe(false);
  });

  it('sex va haydovchi isboti bir-birini bosmaydi', () => {
    const now = new Date('2026-11-02T10:00:00Z');
    const item = { labelProofs: { dispatch: '2026-11-02T09:58:00Z', load: '2026-11-02T09:59:00Z' } };
    expect(hasLabelProof(item, 'dispatch', 'umid', now)).toBe(true);
    expect(hasLabelProof(item, 'load', 'umid', now)).toBe(true);
  });

  it('buyum isboti skanerlaganning o‘ziniki, berishda esa hamma birga skanerlaydi', () => {
    const now = new Date('2026-11-02T10:00:00Z');
    const by = { at: '2026-11-02T09:58:00Z', by: 'aziz' };
    const item = { labelProofs: { wash_start: by, dispatch: by } };
    expect(hasLabelProof(item, 'wash_start', 'aziz', now)).toBe(true);
    expect(hasLabelProof(item, 'wash_start', 'umid', now)).toBe(false);
    expect(hasLabelProof(item, 'dispatch', 'umid', now)).toBe(true);
  });

  it('holat isbotni talab qiladi, yuvuvchi to‘g‘ridan-to‘g‘ri o‘tolmaydi', () => {
    expect(proofStepForStatus(OrderLifecycleStatus.WASHING)).toBe('wash_start');
    expect(proofStepForStatus(OrderLifecycleStatus.PACKAGING)).toBe('pack_start');
    // Tugatish skanersiz: buyum o'sha odamning qo'lida.
    expect(proofStepForStatus(OrderLifecycleStatus.WASHED)).toBeNull();
    expect(proofStepForStatus(OrderLifecycleStatus.PACKAGED)).toBeNull();
    expect(proofStepForStatus(OrderLifecycleStatus.QUEUED)).toBeNull();
  });

  it('qabul to‘sig‘i yorliqsiz va skanerlanmaganni sanaydi', () => {
    const at = new Date();
    expect(
      intakeLabelGap([
        { labelPrintedAt: null, intakeScannedAt: null },
        { labelPrintedAt: at, intakeScannedAt: null },
        { labelPrintedAt: at, intakeScannedAt: at },
      ]),
    ).toEqual({ unprinted: 1, unscanned: 1 });
  });
});

describe('sexga qabul — o‘qish va qabul alohida', () => {
  // Kod o'qilganda gilam qabul qilinMAYDI: odam buyum kartasini ko'rib
  // «Ha, shu buyum» bosadi (`intakeScan`). Tekshiruv biror narsa yozsa yorliq
  // boshqa gilamga yopishgani ushlanmasdi.
  it('intakeCheck hech narsa yozmaydi', () => {
    const src = require('node:fs').readFileSync(
      require('node:path').join(__dirname, 'order-label.service.ts'),
      'utf8',
    ) as string;
    const start = src.indexOf('async intakeCheck(');
    const body = src.slice(start, src.indexOf('async intakeMismatch(', start));
    expect(start).toBeGreaterThan(0);
    expect(body).not.toContain('.update(');
    expect(body).not.toContain("this.record(");
    expect(src).toContain("this.record(item.id, 'mismatch'");
  });
});

describe('bosqich skaneri — tekshiruv yozmaydi, bekor qilish bor', () => {
  it('proofCheck hech narsa yozmaydi, proofUndo iz qoldiradi', () => {
    const src = require('node:fs').readFileSync(
      require('node:path').join(__dirname, 'order-label.service.ts'),
      'utf8',
    ) as string;
    const start = src.indexOf('async proofCheck(');
    const body = src.slice(start, src.indexOf('async proofUndo(', start));
    expect(start).toBeGreaterThan(0);
    expect(body).not.toContain('.update(');
    expect(body).not.toContain('this.record(');
    expect(src).toContain("this.record(item.id, 'proof_undo'");
  });
});

describe('bosqich isboti — BIR MARTALIK', () => {
  // Isbot 15 daqiqa qayta ishlatilardi: amal bekor qilinib qayta bosilsa
  // skanersiz o'tib ketardi (foydalanuvchi topgan). Endi tekshirgan amal uni
  // o'zi, tranzaksiya oxirida o'chiradi — biri unutilsa shu yerda ko'rinadi.
  it.each(['order-workshop.service.ts', 'order-delivery.service.ts'])(
    '%s: har tekshiruvga bitta `consume`',
    (file) => {
      const src = readFileSync(join(__dirname, file), 'utf8');
      const asserts = src.match(/labels\.assert(Item|Order|Release)Proof\(/g) ?? [];
      const consumes = src.match(/labels\.consume\(/g) ?? [];
      expect(asserts.length).toBeGreaterThan(0);
      expect(consumes).toHaveLength(asserts.length);
    },
  );
});
