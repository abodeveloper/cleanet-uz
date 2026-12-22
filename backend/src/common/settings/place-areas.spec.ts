import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  PLACE_AREAS_MAX,
  areaForLine,
  areasForLine,
  dryingAreasFor,
  sanitizeLinePlaces,
  sanitizePlaceAreas,
  stageAreas,
  type PlaceAreaSource,
} from './place-areas';

const company: PlaceAreaSource = {
  fieldRules: { drying_location: 'optional' },
  intakeLocations: { mode: 'linear', rows: 5, columns: 1, express: ['A'] },
  dryingLocations: { mode: 'linear', rows: 3, columns: 1, express: [] },
  packagingRacks: { mode: 'grid', rows: 2, columns: 3 },
  placeAreas: {
    drying: [
      {
        id: 'rotor-dry',
        name: 'Rotor quritish',
        mode: 'required',
        layout: { mode: 'linear', rows: 6, columns: 1, express: ['B'] },
      },
    ],
  },
};

describe('place areas', () => {
  it('quriydigan buyum: bo‘limda so‘ralmasa ham «Umumiy» quritish ixtiyoriy', () => {
    const line = { places: { drying: [AREA_NOT_ASKED] } } as never;
    const required = {
      ...company,
      fieldRules: { drying_location: 'required' },
    } as PlaceAreaSource;
    expect(dryingAreasFor(required, line, false)).toBeNull();
    expect(dryingAreasFor(required, line, true)).toMatchObject([
      { id: DEFAULT_AREA_ID, mode: 'optional' },
    ]);
    // Korxonada umuman o'chirilgan — taklif ham yo'q; bo'limning o'z joyi — o'sha.
    const off = {
      ...company,
      fieldRules: { drying_location: 'off' },
    } as PlaceAreaSource;
    expect(dryingAreasFor(off, line, true)).toBeNull();
    expect(
      dryingAreasFor(required, { places: { drying: ['rotor-dry'] } }, true),
    ).toMatchObject([{ id: 'rotor-dry', mode: 'required' }]);
  });

  it('«Umumiy» hudud — korxonaning hozirgi sozlamasi, birinchi turadi', () => {
    const drying = stageAreas('drying', company);
    expect(drying.map((a) => a.id)).toEqual([DEFAULT_AREA_ID, 'rotor-dry']);
    expect(drying[0]).toMatchObject({ mode: 'optional', layout: { rows: 3 } });
    // Sozlamada yo'q maydon — standart (majburiy).
    expect(stageAreas('intake', company)[0]).toMatchObject({
      mode: 'required',
      layout: { rows: 5, express: ['A'] },
    });
    expect(stageAreas('rack', company)[0].layout).toMatchObject({
      mode: 'grid',
      rows: 2,
      columns: 3,
    });
  });

  it('bo‘lim tanlovi: hudud, so‘ralmaydi yoki «Umumiy»', () => {
    const rotor = { places: { drying: 'rotor-dry', rack: AREA_NOT_ASKED } };
    expect(areaForLine('drying', company, rotor)?.id).toBe('rotor-dry');
    expect(areaForLine('rack', company, rotor)).toBeNull();
    expect(areaForLine('intake', company, rotor)?.id).toBe(DEFAULT_AREA_ID);
    // Bo'limsiz buyum va o'chirilgan hudud — «Umumiy».
    expect(areaForLine('drying', company, null)?.id).toBe(DEFAULT_AREA_ID);
    expect(
      areaForLine('drying', company, { places: { drying: 'gone' } })?.id,
    ).toBe(DEFAULT_AREA_ID);
  });

  it('tanlovni tozalash: noma’lum hudud va «default» saqlanmaydi', () => {
    expect(
      sanitizeLinePlaces(
        { drying: 'gone', intake: DEFAULT_AREA_ID, rack: AREA_NOT_ASKED },
        company,
      ),
    ).toEqual({ rack: [AREA_NOT_ASKED] });
    // Quritish/javon — ro'yxat; eski bitta satr ham ro'yxatga keltiriladi.
    expect(sanitizeLinePlaces({ drying: 'rotor-dry' }, company)).toEqual({
      drying: ['rotor-dry'],
    });
    expect(
      sanitizeLinePlaces(
        { drying: ['rotor-dry', 'gone', 'rotor-dry', DEFAULT_AREA_ID] },
        company,
      ),
    ).toEqual({ drying: ['rotor-dry', DEFAULT_AREA_ID] });
    // `none` boshqalarini olib tashlaydi; qabulda faqat bitta.
    expect(
      sanitizeLinePlaces({ rack: [DEFAULT_AREA_ID, AREA_NOT_ASKED] }, company),
    ).toEqual({ rack: [AREA_NOT_ASKED] });
    expect(
      sanitizeLinePlaces({ intake: [AREA_NOT_ASKED, 'x'] }, company),
    ).toEqual({ intake: AREA_NOT_ASKED });
  });

  it('bir nechta joy: tartib saqlanadi, o‘chirib qo‘yilgani tushadi, hech biri qolmasa «Umumiy»', () => {
    const withWinter: PlaceAreaSource = {
      ...company,
      placeAreas: {
        drying: [
          ...(company.placeAreas!.drying ?? []),
          {
            id: 'winter',
            name: 'Qishki quritish',
            mode: 'required',
            layout: { mode: 'linear', rows: 4, columns: 1, express: [] },
            active: false,
          },
        ],
      },
    };
    const line = { places: { drying: ['winter', 'rotor-dry'] } };
    expect(areasForLine('drying', withWinter, line)?.map((a) => a.id)).toEqual([
      'rotor-dry',
    ]);
    expect(
      areasForLine('drying', withWinter, {
        places: { drying: ['winter'] },
      })?.map((a) => a.id),
    ).toEqual([DEFAULT_AREA_ID]);
    // O'chirilgan holat saqlanadi, yoqilgani yozilmaydi.
    expect(sanitizePlaceAreas(withWinter.placeAreas).drying?.[1].active).toBe(
      false,
    );
    expect(
      'active' in sanitizePlaceAreas(withWinter.placeAreas).drying![0],
    ).toBe(false);
  });

  it('saqlangan ro‘yxat: buzuq, takror nom va maxsus id tashlanadi', () => {
    const area = (id: string, name: string) => ({
      id,
      name,
      mode: 'weird',
      layout: { rows: 2, columns: 3 },
    });
    const clean = sanitizePlaceAreas({
      rack: [
        area('a', 'Nozik javon'),
        area('b', ' nozik   JAVON '),
        area(DEFAULT_AREA_ID, 'X'),
        area(AREA_NOT_ASKED, 'Y'),
        area('c', '   '),
        null,
      ],
      unknown: [area('z', 'Z')],
    });
    expect(clean).toEqual({
      rack: [
        {
          id: 'a',
          name: 'Nozik javon',
          mode: 'required',
          layout: { mode: 'grid', rows: 2, columns: 3 },
        },
      ],
    });
    const many = Array.from({ length: PLACE_AREAS_MAX + 3 }, (_, i) =>
      area(`id${i}`, `Hudud ${i}`),
    );
    expect(sanitizePlaceAreas({ intake: many }).intake).toHaveLength(
      PLACE_AREAS_MAX,
    );
  });
});
