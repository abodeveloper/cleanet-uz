import {
  mapYandexGeoObject,
  mapYandexResponse,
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
