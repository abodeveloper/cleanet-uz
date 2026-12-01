import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderType,
  ServiceUnitType,
} from '../../common/enums';
import { Order } from '../../entities/order.entity';
import { OrderSupportService } from './order-support.service';

/**
 * Standart ↔ tezkor (rahbar, 2026-12-01): katalog narxida turgan buyum
 * yangi tur narxiga o'tadi; qo'lda / kelishuvda yozilgan va chiqib ketgan
 * buyum tegilmaydi.
 */
describe('repriceItemsForOrderType', () => {
  const service = {
    pricePerUnit: '15000.00',
    onSitePricePerUnit: null,
    expressPricePerUnit: '22000.00',
    unitType: ServiceUnitType.SQ_METER,
  };
  const item = (
    id: string,
    unitPrice: string,
    itemStatus = OrderLifecycleStatus.QUEUED,
  ) => ({
    id,
    unitPrice,
    itemStatus,
    service,
  });

  function run(order: Partial<Order>, fromType: OrderType | null) {
    const updates: Array<{ id: string; unitPrice: string }> = [];
    const manager = {
      getRepository: (e: unknown) =>
        e === Order
          ? { findOne: () => Promise.resolve(order) }
          : {
              update: (w: { id: string }, v: { unitPrice: string }) => {
                updates.push({ id: w.id, unitPrice: v.unitPrice });
                return Promise.resolve();
              },
            },
    };
    const svc = Object.create(
      OrderSupportService.prototype,
    ) as OrderSupportService;
    return svc
      .repriceItemsForOrderType('o1', fromType, manager as never)
      .then(() => updates);
  }

  it('standart → tezkor: faqat katalog narxidagi tirik buyum', async () => {
    const updates = await run(
      {
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        orderType: OrderType.EXPRESS,
        items: [
          item('a', '15000.00'),
          item('manual', '13000.00'),
          item('lost', '15000.00', OrderLifecycleStatus.CANCELLED),
        ] as never,
      },
      OrderType.STANDARD,
    );
    expect(updates).toEqual([{ id: 'a', unitPrice: '22000.00' }]);
  });

  it('tezkor → standart qaytadi; tur o‘zgarmagan bo‘lsa — hech narsa', async () => {
    const order = {
      fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
      orderType: OrderType.STANDARD,
      items: [item('a', '22000.00')] as never,
    };
    expect(await run(order, OrderType.EXPRESS)).toEqual([
      { id: 'a', unitPrice: '15000.00' },
    ]);
    expect(await run(order, OrderType.STANDARD)).toEqual([]);
  });
});
