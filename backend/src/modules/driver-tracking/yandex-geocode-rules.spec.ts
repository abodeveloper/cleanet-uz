import {
  mapYandexGeoObject,
  mapYandexPlacesResponse,
  mapYandexResponse,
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

describe('mergeYandexHits', () => {
  it('Places birinchi, yaqin dublikat tashlanadi', () => {
    const merged = mergeYandexHits(
      [{ lat: 41.31, lng: 69.24, displayName: 'Stadion' }],
      [
        { lat: 41.3101, lng: 69.2401, displayName: 'Mahalla' },
        { lat: 41.5, lng: 69.5, displayName: 'Boshqa' },
      ],
      5,
    );
    expect(merged.map((h) => h.displayName)).toEqual(['Stadion', 'Boshqa']);
  });
});
