import { describe, expect, it } from 'vitest';
import { formatGeocodeHit, toLatin, toUzbekPlaceName } from './geocode';

describe('formatGeocodeHit', () => {
  it('qisqa asosiy qator; ruscha atama — o‘zbekcha', () => {
    const hit = formatGeocodeHit(
      'Chilonzor dahasi 9-mavze, Чапаната улица, Чиланзарский район, Toshkent, 100115, Oʻzbekiston',
    );
    expect(hit.primary).toBe('Chilonzor dahasi 9-mavze');
    expect(hit.secondary).toContain("Chapanata ko'chasi");
    expect(hit.secondary).toContain('Chilanzar tumani');
    expect(hit.secondary).not.toMatch(/ulitsa|rayon|Chilanzarskiy/i);
    expect(hit.secondary).not.toMatch(/[\u0400-\u04FF]/);
    expect(hit.shortAddress).not.toMatch(/100115|Oʻzbekiston/i);
  });

  it('bo‘sh satrni xavfsiz qaytaradi', () => {
    expect(formatGeocodeHit('  ').primary).toBe('');
  });
});

describe('toUzbekPlaceName', () => {
  it('ruscha atamalarni o‘zbekchasiga aylantiradi (faqat translit emas)', () => {
    expect(toUzbekPlaceName('улица Янгиабад, Махалля Аргун')).toBe(
      "Yangiabad ko'chasi, Argun mahallasi",
    );
    expect(toUzbekPlaceName('Чапаната улица, Чиланзарский район')).toBe(
      "Chapanata ko'chasi, Chilanzar tumani",
    );
  });

  it('toLatin faqat harfma-harf (eski xatti-harakat)', () => {
    expect(toLatin('улица Янгиабад')).toBe('ulitsa Yangiabad');
  });
});
