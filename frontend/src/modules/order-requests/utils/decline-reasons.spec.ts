import { describe, expect, it } from 'vitest';
import { declineReasonName, declineReasonOptions } from './decline-reasons';

const t = (key: string) => key.split('.').pop()!;
const reasons = {
  hidden: ['schedule'],
  own: [
    { code: 'own_1', name: 'Hidi yoqmadi', hidden: false, removed: false },
    { code: 'own_2', name: 'Eski sabab', hidden: false, removed: true },
    { code: 'own_3', name: 'Yopiq', hidden: true, removed: false },
  ],
};

describe('voz kechish sabablari', () => {
  it('sozlama kelmagan bo‘lsa — tayyor olti sabab', () => {
    expect(declineReasonOptions(undefined, t).map((o) => o.value)).toEqual([
      'price',
      'schedule',
      'not_needed',
      'went_elsewhere',
      'out_of_area',
      'other',
    ]);
  });

  it('o‘chirilgani chiqmaydi, o‘ziniki «Boshqa» dan oldin', () => {
    expect(declineReasonOptions(reasons, t)).toEqual([
      { value: 'price', label: 'price' },
      { value: 'not_needed', label: 'not_needed' },
      { value: 'went_elsewhere', label: 'went_elsewhere' },
      { value: 'out_of_area', label: 'out_of_area' },
      { value: 'own_1', label: 'Hidi yoqmadi' },
      { value: 'other', label: 'other' },
    ]);
  });

  it('eski murojaatda olib tashlangan sabab nomi bilan, kod hech qachon ko‘rinmaydi', () => {
    expect(declineReasonName('own_2', reasons, t)).toBe('Eski sabab');
    expect(declineReasonName('silent', reasons, t)).toBe('silent');
    expect(declineReasonName('own_9', reasons, t)).toBe('other');
  });
});
