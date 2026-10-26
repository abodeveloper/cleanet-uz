import {
  mapYandexGeoObject,
  mapYandexPlacesResponse,
  mapYandexResponse,
  mapYandexSuggestResponse,
  mergeYandexHits,
  parseYandexPos,
} from './yandex-geocode-rules';

describe('parseYandexPos', () => {
  it('lng lat tartibini o‘qiydi', () => {
    expect(parseYandexPos('69.24 41.31')).toEqual({ lat: 41.31, lng: 69.24 });
  });

  it('buzilgan — null', () => {
    expect(parseYandexPos('')).toBeNull();
    expect(parseYandexPos('faqat-bitta')).toBeNull();
  });
});

describe('mapYandexGeoObject', () => {
  it('formatted manzilni o‘zbek lotinga keltiradi', () => {
    expect(
      mapYandexGeoObject({
        Point: { pos: '65.37 40.12' },
        metaDataProperty: {
          GeocoderMetaData: {
            Address: { formatted: 'улица Янгиабад, Навоий' },
          },
        },
      }),
    ).toEqual({
      lat: 40.12,
      lng: 65.37,
      displayName: "Yangiabad ko'chasi, Navoiy",
    });
  });
});

describe('mapYandexResponse', () => {
  it('bo‘sh yoki buzilgan — []', () => {
    expect(mapYandexResponse(null)).toEqual([]);
    expect(mapYandexResponse({})).toEqual([]);
  });

  it('featureMember dan hitlar', () => {
    const hits = mapYandexResponse({
      response: {
        GeoObjectCollection: {
          featureMember: [
            {
              GeoObject: {
                name: 'Chilonzor',
                Point: { pos: '69.2 41.3' },
                metaDataProperty: {
                  GeocoderMetaData: { text: 'Chilonzor, Toshkent' },
                },
              },
            },
          ],
        },
      },
    });
    expect(hits).toEqual([
      { lat: 41.3, lng: 69.2, displayName: 'Chilonzor, Toshkent' },
    ]);
  });
});

describe('mapYandexPlacesResponse', () => {
  it('stadion nomini manzildan oldin qo‘yadi', () => {
    const hits = mapYandexPlacesResponse({
      features: [
        {
          geometry: { type: 'Point', coordinates: [69.24, 41.31] },
          properties: {
            name: 'Milliy stadion',
            CompanyMetaData: {
              name: 'Bunyodkor stadioni',
              address: 'Toshkent, Bunyodkor shoh ko‘chasi',
            },
          },
        },
      ],
    });
    expect(hits).toEqual([
      {
        lat: 41.31,
        lng: 69.24,
        displayName: 'Bunyodkor stadioni, Toshkent, Bunyodkor shoh ko‘chasi',
      },
    ]);
  });
});

describe('mapYandexSuggestResponse', () => {
  it('uri va manzil matnini oladi (koordinata yo‘q)', () => {
    const hints = mapYandexSuggestResponse({
      results: [
        {
          title: { text: 'Chilonzor' },
          subtitle: { text: 'Toshkent' },
          address: { formatted_address: 'Chilonzor, Toshkent' },
          uri: 'ymapsbm1://geo?data=abc',
        },
        {
          title: { text: 'bo‘sh' },
          // uri yo‘q — matn bilan keyinroq Geocoder
        },
      ],
    });
    expect(hints).toEqual([
      {
        label: 'Chilonzor, Toshkent',
        uri: 'ymapsbm1://geo?data=abc',
      },
      { label: "bo‘sh" },
    ]);
  });

  it('bo‘sh yoki buzilgan — []', () => {
    expect(mapYandexSuggestResponse(null)).toEqual([]);
    expect(mapYandexSuggestResponse({})).toEqual([]);
  });
});

describe('mergeYandexHits', () => {
  it('Suggest → Places → Geocoder; yaqin dublikat tashlanadi', () => {
    const merged = mergeYandexHits(
      [{ lat: 41.31, lng: 69.24, displayName: 'Stadion' }],
      [
        { lat: 41.3101, lng: 69.2401, displayName: 'Mahalla' },
        { lat: 41.5, lng: 69.5, displayName: 'Boshqa' },
      ],
      5,
      [{ lat: 41.2, lng: 69.2, displayName: 'Taklif' }],
    );
    expect(merged.map((h) => h.displayName)).toEqual([
      'Taklif',
      'Stadion',
      'Boshqa',
    ]);
  });
});
