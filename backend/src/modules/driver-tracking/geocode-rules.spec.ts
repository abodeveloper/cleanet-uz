import {
  cacheQueryKey,
  mapNominatimHit,
  normalizeSearchQuery,
} from './geocode-rules';

describe('normalizeSearchQuery', () => {
  it('bo‘sh yoki juda qisqa — null', () => {
    expect(normalizeSearchQuery('')).toBeNull();
    expect(normalizeSearchQuery(' a ')).toBeNull();
  });

  it('kichik harf va bo‘shliqlarni birlashtiradi', () => {
    expect(normalizeSearchQuery('  Chilonzor   9  ')).toBe('chilonzor 9');
  });
});

describe('cacheQueryKey', () => {
  it('manba prefiksini qo‘yadi', () => {
    expect(cacheQueryKey('yandex', 'chilonzor')).toBe('y2:chilonzor');
    expect(cacheQueryKey('nominatim', 'chilonzor')).toBe('n:chilonzor');
  });
});

describe('mapNominatimHit', () => {
  it('to‘g‘ri qatorni hit qiladi', () => {
    expect(
      mapNominatimHit({
        lat: '41.3',
        lon: '69.2',
        display_name: 'Chilonzor, Toshkent',
      }),
    ).toEqual({
      lat: 41.3,
      lng: 69.2,
      displayName: 'Chilonzor, Toshkent',
    });
  });

  it('kirill/ruscha atamani sof o‘zbek lotinga o‘tkazadi', () => {
    expect(
      mapNominatimHit({
        lat: '40.1',
        lon: '65.3',
        display_name: 'улица Янгиабад, Махалля Аргун, Навоий',
      })?.displayName,
    ).toBe("Yangiabad ko'chasi, Argun mahallasi, Navoiy");
  });

  it('buzilgan qator — null', () => {
    expect(mapNominatimHit({ lat: 'x', lon: '69' })).toBeNull();
    expect(mapNominatimHit({ lat: '41', lon: '69', display_name: '' })).toBeNull();
  });
});
