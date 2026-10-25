import { placeKey, shortPlaceName } from './geo-place-rules';

describe('joy nomi', () => {
  it('qishloq va tuman', () => {
    expect(
      shortPlaceName({
        village: 'Qalqonota',
        county: 'Karmana tumani',
        state: 'Navoiy viloyati',
      }),
    ).toBe('Qalqonota, Karmana tumani');
  });

  it('shahar ichida — mahalla va shahar', () => {
    expect(shortPlaceName({ suburb: 'Chilonzor', city: 'Toshkent' })).toBe(
      'Chilonzor, Toshkent',
    );
  });

  it('aholi punkti yo‘q — shahar va tuman, takrorsiz', () => {
    expect(shortPlaceName({ county: 'Karmana tumani', town: 'Karmana' })).toBe(
      'Karmana, Karmana tumani',
    );
    expect(shortPlaceName({ county: 'Karmana tumani' })).toBe('Karmana tumani');
    expect(shortPlaceName({ city: 'Navoiy', county: 'Navoiy' })).toBe('Navoiy');
  });

  it('faqat yo‘l yoki hech narsa', () => {
    expect(shortPlaceName({ road: 'A-379' })).toBe('A-379');
    expect(shortPlaceName({})).toBeNull();
    expect(shortPlaceName(null)).toBeNull();
  });

  it('kesh katagi ~100 m', () => {
    expect(placeKey(40.12349, 65.36781)).toEqual({
      latKey: 40.123,
      lngKey: 65.368,
    });
  });
});
