import { OrderLifecycleStatus as S } from '../../common/enums';
import { askedPlaces } from './workshop-item-list';

const line = (places: object = {}) => ({ id: 'l', name: 'Nozik', places });
const item = (itemStatus: S, extra: object = {}) =>
  ({
    itemStatus,
    order: {},
    service: { dryingMinutes: 180 },
    ...extra,
  }) as never;
const modes = (mode: string) => ({
  fieldRules: {
    intake_location: mode,
    drying_location: mode,
    packaging_rack: mode,
  } as never,
});
const washed = (extra: object = {}) =>
  item(S.WASHED, {
    washedAt: new Date(0),
    dryReadyAt: new Date(3_600_000),
    ...extra,
  });

describe('«joyi yozilmagan» — faqat joy so‘raladigan buyum', () => {
  it('korxona joy ishlatmasa — hech bir buyum', () => {
    const off = modes('off');
    expect(askedPlaces(item(S.QUEUED), 'wash_queue', off, line())).toBeNull();
    expect(askedPlaces(washed(), 'drying', off, line())).toBeNull();
    expect(askedPlaces(item(S.PACKAGED), null, off, line())).toBeNull();
  });

  it('qabul va javonda ixtiyoriy joy kamchilik emas, quritishda — kamchilik', () => {
    const optional = modes('optional');
    expect(
      askedPlaces(item(S.QUEUED), 'wash_queue', optional, line()),
    ).toBeNull();
    expect(askedPlaces(item(S.PACKAGED), null, optional, line())).toBeNull();
    expect(askedPlaces(washed(), 'drying', optional, line())).toHaveLength(1);
  });

  it('majburiy bo‘lsa so‘raladi, bo‘lim «so‘ralmasin» desa — yo‘q', () => {
    const on = modes('required');
    expect(askedPlaces(item(S.QUEUED), 'wash_queue', on, line())).toHaveLength(
      1,
    );
    expect(
      askedPlaces(item(S.QUEUED), 'wash_queue', on, line({ intake: 'none' })),
    ).toBeNull();
    // Quritishda ho'l buyum baribir qayerdadir turibdi.
    expect(
      askedPlaces(washed(), 'drying', on, line({ drying: ['none'] })),
    ).toEqual([expect.objectContaining({ id: 'default', mode: 'optional' })]);
  });

  it('quruq chiqqan va ombordagi buyumning yoziladigan joyi yo‘q', () => {
    const on = modes('required');
    expect(
      askedPlaces(washed({ dryReadyAt: null }), 'pack_queue', on, line()),
    ).toBeNull();
    expect(
      askedPlaces(
        item(S.IN_STORAGE, { order: { storedAt: new Date() } }),
        null,
        on,
        line(),
      ),
    ).toBeNull();
  });
});
