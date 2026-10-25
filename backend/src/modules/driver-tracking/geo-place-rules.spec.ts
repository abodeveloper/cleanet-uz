import { placeKey, shortPlaceName } from './geo-place-rules';

/** Haqiqiy Nominatim javoblari (zoom=17, accept-language=uz). */
describe('joy nomi', () => {
  it('shahar — ko‘cha, mahalla, tuman', () => {
    expect(
      shortPlaceName({
        road: "Qatortol ko'chasi",
        neighbourhood: 'Chilonzor-9',
        suburb: 'Chilonzor',
        district: 'Chilonzor Tumani',
        city: 'Toshkent',
      }),
    ).toBe("Qatortol ko'chasi, Chilonzor-9, Chilonzor tumani");
  });

  it('tuman markazi — mahalla nomining ortiqcha qismi kesiladi', () => {
    expect(
      shortPlaceName({
        road: "Argun shox ko'chasi",
        residential: "Arg'un mahallasi. Xuja Hayron axoli punkti",
        town: 'Karmana',
        county: 'Karmana tumani',
        state: 'Navoiy Viloyati',
      }),
    ).toBe("Argun shox ko'chasi, Arg'un mahallasi, Karmana tumani");
  });

  it('ko‘cha yo‘q — mahalla, tuman, shahar', () => {
    expect(
      shortPlaceName({
        neighbourhood: 'Chilonzor-9',
        district: 'Chilonzor Tumani',
        city: 'Toshkent',
      }),
    ).toBe('Chilonzor-9, Chilonzor tumani, Toshkent');
    expect(
      shortPlaceName({ village: 'Qalqonota', county: 'Karmana tumani' }),
    ).toBe('Qalqonota, Karmana tumani');
  });

  it('takror yozilmaydi, bo‘sh javob — null', () => {
    expect(shortPlaceName({ city: 'Navoiy', county: 'Navoiy' })).toBe('Navoiy');
    expect(shortPlaceName({ state: 'Navoiy Viloyati' })).toBe(
      'Navoiy Viloyati',
    );
    expect(shortPlaceName({})).toBeNull();
    expect(shortPlaceName(null)).toBeNull();
  });

  it('kesh katagi ~55 m', () => {
    expect(placeKey(40.12349, 65.36781)).toEqual({
      latKey: 40.1235,
      lngKey: 65.368,
    });
  });
});
