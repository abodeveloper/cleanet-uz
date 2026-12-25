import { describe, expect, it } from 'vitest';
import { requestPlace } from './request-place';

describe('so‘rovdagi joy formaga', () => {
  const location = { lat: 41.36, lng: 69.28 };
  it('matn va nuqta birga, podyezd tafsilotga', () => {
    expect(requestPlace({ addressText: 'Yunusobod 4 · 2-podyezd', location }, 'Nuqta')).toEqual({
      address: 'Yunusobod 4',
      details: '2-podyezd',
      lat: 41.36,
      lng: 69.28,
    });
  });
  it('nuqtasiz matn — eski nuqta qolmaydi; matnsiz nuqta — kartaning matni qo‘yilmaydi', () => {
    expect(requestPlace({ addressText: 'Yunusobod 4', location: null }, 'Nuqta')).toMatchObject({ lat: undefined });
    expect(requestPlace({ addressText: ' ', location }, 'Nuqta')).toMatchObject({ address: 'Nuqta', lat: 41.36 });
  });
  it('joy aytilmagan — karta qoladi', () => {
    expect(requestPlace({ addressText: null, location: null }, 'Nuqta')).toBeNull();
  });
});
