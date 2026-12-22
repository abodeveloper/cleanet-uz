import { OrderLifecycleStatus as S } from '../enums';
import { itemPlaceOf, placeStageOf } from './item-place.util';

const item = (itemStatus: S, extra: object = {}) =>
  ({ itemStatus, intakeLocation: null, ...extra }) as never;
const order = (extra: object = {}) =>
  ({ intakeLocation: null, storedAt: null, ...extra }) as never;

describe('buyum hozir qaysi joyda', () => {
  it('bosqich holatdan: navbatda — qabul, yuvilgan — quritish, tayyor — javon', () => {
    expect(placeStageOf(item(S.QUEUED), order())).toBe('intake');
    expect(placeStageOf(item(S.WASHED), order())).toBe('drying');
    expect(placeStageOf(item(S.READY_FOR_DELIVERY), order())).toBe('rack');
    // Qadoqlanayotgani joyda emas — odamning qo'lida.
    expect(placeStageOf(item(S.PACKAGING), order())).toBeNull();
  });

  it('ombor — joy maydoni o‘chirilgan bo‘lsa ham; binodan chiqqani hech qayerda', () => {
    const packed = item(S.PACKAGED, { rackNumber: 'A1' });
    expect(placeStageOf(packed, order({ storedAt: new Date() }))).toBe(
      'warehouse',
    );
    expect(itemPlaceOf(packed, order({ storedAt: new Date() }))).toBeNull();
    expect(
      placeStageOf(packed, order({ workshopReleasedAt: new Date() })),
    ).toBeNull();
  });

  it('buyurtma darajasidagi qabul joyi — «Umumiy»da, buyumniki ustun', () => {
    const at = order({ intakeLocation: 'A' });
    expect(itemPlaceOf(item(S.QUEUED, { intakeAreaId: 'x' }), at)).toEqual({
      stage: 'intake',
      areaId: 'default',
      code: 'A',
    });
    expect(
      itemPlaceOf(
        item(S.QUEUED, { intakeAreaId: 'x', intakeLocation: 'C' }),
        at,
      ),
    ).toEqual({ stage: 'intake', areaId: 'x', code: 'C' });
  });

  it('o‘tgan bosqichning joyi hozirgi joy emas', () => {
    expect(
      itemPlaceOf(item(S.WASHED, { intakeLocation: 'A' }), order()),
    ).toBeNull();
  });
});
