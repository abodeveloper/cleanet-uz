import { describe, expect, it } from 'vitest';
import { translateIn } from '@/i18n';
import type { ItemStart } from '@/modules/orders';
import { startReason } from './start-reason';

const base: ItemStart = {
  group: 'today',
  deadlineAt: 'D',
  startBy: null,
  passed: false,
  late: false,
  dryingMinutes: null,
};
const say = (over: Partial<ItemStart>) =>
  startReason({ ...base, ...over }, (key, params) => translateIn('uz-Latn', key, params), {
    day: (iso) => (iso === 'D' ? 'Bugun 18:00' : 'Ertaga 11:00'),
    time: () => '11:00',
    duration: () => '24 soat',
  });

describe('startReason — nega shu buyum shu yerda', () => {
  it('maketdagi gap: shoshilinch buyum', () => {
    expect(say({ group: 'urgent' })).toBe('Muddati bugun 18:00. Hozir shuni boshlang.');
    expect(say({ group: 'urgent', late: true })).toBe('Muddati bugun 18:00 edi. Hozir shuni boshlang.');
    expect(say({ group: 'urgent', deadlineAt: null })).toBe('Hozir shuni boshlang.');
  });
  it('soat faqat server bergan bo‘lsa yoziladi', () => {
    expect(say({ dryingMinutes: 1440 })).toBe('24 soat quriydi. Bugun boshlang. Muddati bugun 18:00.');
    expect(say({ dryingMinutes: 1440, startBy: 'S' })).toBe(
      '24 soat quriydi. Bugun 11:00 gacha boshlang. Muddati bugun 18:00.',
    );
  });
  it('boshlash vaqti o‘tgan — eski soat ko‘rsatilmaydi', () => {
    expect(say({ startBy: 'S', passed: true })).not.toContain('11:00');
  });
  it('keyinroq bo‘ladigani va muddatsizi', () => {
    expect(say({ group: 'later', startBy: 'S' })).toBe(
      'Ertaga 11:00 gacha boshlansa ham ulguradi. Muddati bugun 18:00.',
    );
    expect(say({ group: 'later', deadlineAt: null })).toContain('Muddati belgilanmagan');
  });
});
