import {
  mergeAddresses,
  placeKey,
  shortPlaceName,
  toLatin,
  toUzbekPlaceName,
} from './geo-place-rules';

/** Haqiqiy Nominatim javoblari (accept-language=uz). */
describe('joy nomi', () => {
  it('ko‘cha, mahalla, shahar — kirill tuman nomi aralashmaydi', () => {
    expect(
      shortPlaceName({
        road: "Orzu ko'chasi",
        residential: "Xoncharbog' mahallasi",
        city: 'Navoiy shahri',
        district: 'Навоий Тумани',
        state: 'Navoiy Viloyati',
      }),
    ).toBe("Orzu ko'chasi, Xoncharbog' mahallasi, Navoiy shahri");
  });

  it('Toshkent — ko‘cha, mahalla, shahar', () => {
    expect(
      shortPlaceName({
        road: "Qatortol ko'chasi",
        neighbourhood: 'Chilonzor-9',
        suburb: 'Chilonzor',
        district: 'Chilonzor Tumani',
        city: 'Toshkent',
      }),
    ).toBe("Qatortol ko'chasi, Chilonzor-9, Toshkent");
  });

  it('tuman markazi — mahalla nomining ortiqcha qismi kesiladi', () => {
    expect(
      shortPlaceName({
        road: "Argun shox ko'chasi",
        residential: "Arg'un mahallasi. Xuja Hayron axoli punkti",
        town: 'Karmana',
        county: 'Karmana tumani',
      }),
    ).toBe("Argun shox ko'chasi, Arg'un mahallasi, Karmana");
  });

  it('ko‘cha yo‘q — mahalla, shahar, tuman; qishloqda tuman', () => {
    expect(
      shortPlaceName({
        residential: "Xoncharbog' mahallasi",
        city: 'Navoiy shahri',
        district: 'Навоий Тумани',
      }),
    ).toBe("Xoncharbog' mahallasi, Navoiy shahri, Navoiy tumani");
    expect(
      shortPlaceName({ village: 'Qalqonota', county: 'Karmana tumani' }),
    ).toBe('Qalqonota, Karmana tumani');
  });

  it('takror yozilmaydi, bo‘sh javob — null', () => {
    expect(shortPlaceName({ city: 'Navoiy', county: 'Navoiy' })).toBe('Navoiy');
    expect(shortPlaceName({})).toBeNull();
    expect(shortPlaceName(null)).toBeNull();
  });

  it('ikki aniqlik birlashadi — ko‘cha qaysi birida bo‘lsa o‘sha', () => {
    // zoom=18: Chilonzorda ko'chasiz uy; zoom=17: ko'cha bor.
    expect(
      mergeAddresses(
        { neighbourhood: 'Chilonzor-9', city: 'Toshkent' },
        { road: "Qatortol ko'chasi", neighbourhood: 'Chilonzor-9' },
      )?.road,
    ).toBe("Qatortol ko'chasi");
    // zoom=18 da ko'cha bor — u ustun.
    expect(
      mergeAddresses({ road: 'Islom Karimov ko‘chasi' }, { road: 'Boshqa' })
        ?.road,
    ).toBe('Islom Karimov ko‘chasi');
    expect(mergeAddresses(null, null)).toBeNull();
  });

  it('kirill → lotin', () => {
    expect(toLatin('Навоий Тумани')).toBe('Navoiy Tumani');
    expect(toLatin('Ғалаба кўчаси')).toBe("G'alaba ko'chasi");
    expect(toLatin('Чилонзор')).toBe('Chilonzor');
    expect(toLatin("Orzu ko'chasi")).toBe("Orzu ko'chasi");
  });

  it('ruscha atama → sof o‘zbek lotin', () => {
    expect(toUzbekPlaceName('улица Янгиабад, Махалля Аргун')).toBe(
      "Yangiabad ko'chasi, Argun mahallasi",
    );
    expect(toUzbekPlaceName('Чапаната улица, Чиланзарский район')).toBe(
      "Chapanata ko'chasi, Chilanzar tumani",
    );
    expect(toUzbekPlaceName('Навоий Тумани')).toBe('Navoiy tumani');
  });

  it('kesh katagi ~55 m', () => {
    expect(placeKey(40.12349, 65.36781)).toEqual({
      latKey: 40.1235,
      lngKey: 65.368,
    });
  });
});
