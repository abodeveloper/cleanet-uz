import { describe, expect, it } from 'vitest';
import { formatWaiverReason } from './waiver-reason';

const LABELS: Record<string, string> = {
  'waiver.types.quality': 'Sifat / shikoyat',
  'waiver.typeHints.quality': 'Sifat muammosi yoki shikoyat sababli',
  'waiver.types.uncollectible': 'Pul olib bo‘lmadi',
  'waiver.typeHints.uncollectible':
    'Mijozdan undirib bo‘lmadi yoki topilmadi',
  'waiver.types.other': 'Boshqa',
  'waiver.typeHints.other': 'Boshqa sabab — izoh majburiy',
};

function t(key: string): string {
  return LABELS[key] ?? key;
}

describe('formatWaiverReason', () => {
  it('eski saqlangan tur nomini tavsifga almashtiradi', () => {
    expect(formatWaiverReason('quality', 'Sifat / shikoyat', t)).toBe(
      'Sifat muammosi yoki shikoyat sababli',
    );
  });

  it('eski kengaytirilgan uncollectible nomini tavsifga almashtiradi', () => {
    expect(
      formatWaiverReason('uncollectible', 'Mijozdan pul olib bo‘lmadi', t),
    ).toBe('Mijozdan undirib bo‘lmadi yoki topilmadi');
  });

  it('bazadagi tavsifni qayta takrorlamaydi', () => {
    expect(
      formatWaiverReason(
        'quality',
        'Sifat muammosi yoki shikoyat sababli',
        t,
      ),
    ).toBe('Sifat muammosi yoki shikoyat sababli');
  });

  it('foydalanuvchi izohini tavsifdan keyin qo‘shadi', () => {
    expect(
      formatWaiverReason('quality', 'Sifat / shikoyat: gilam dog‘i', t),
    ).toBe('Sifat muammosi yoki shikoyat sababli · gilam dog‘i');
  });

  it('boshqa turi uchun yozilgan izohni o‘zini qaytaradi', () => {
    expect(formatWaiverReason('other', 'Alohida kelishuv', t)).toBe(
      'Alohida kelishuv',
    );
  });
});
