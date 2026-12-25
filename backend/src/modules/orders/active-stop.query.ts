import { orderPinSql } from '../../common/utils/order-service-address.util';
import type { EntityManager } from 'typeorm';

/**
 * Haydovchining HOZIRGI faol manzili — bir vaqtda bitta mijozga yo'lga
 * chiqiladi (`assertNoOtherActiveStop`). Olib kelishda «Yo'lda» (mashinaga
 * hali olinmagan), yetkazishda yo'lga chiqilgan (qaytarilgani emas).
 * BITTA so'rov — to'siq ham, reys taxmini ham (`OrderStopRouteService`)
 * shuni ishlatadi: reys «avval shu mijozni tugatasiz» deb hisoblanadi.
 */
export interface ActiveStopRow {
  orderId: string;
  orderNumber: number;
  leg: 'pickup' | 'delivery';
  /** Mijoz nuqtasi — «bitta tashrif» (bir joydagi ikki ish) uchun. */
  lat: number | null;
  lng: number | null;
}

/** Haydovchining BARCHA faol manzillari (odatda bitta; bir joyda — bir nechta). */
export async function findActiveStopRows(
  manager: EntityManager,
  companyId: string,
  driverId: string,
  excludeOrderId: string | null = null,
): Promise<ActiveStopRow[]> {
  const rows: {
    id: string;
    order_number: number;
    leg: 'pickup' | 'delivery';
    lat: number | null;
    lng: number | null;
  }[] = await manager.query(
    `SELECT o.id, o.order_number,
            CASE WHEN o.delivery_driver_id = $3 AND o.status = 'out_for_delivery'
                 THEN 'delivery' ELSE 'pickup' END AS leg,
            ${orderPinSql('lat')}::float AS lat,
            ${orderPinSql('lng')}::float AS lng
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
      WHERE o.company_id = $1 AND ($2::uuid IS NULL OR o.id <> $2)
        AND o.fulfillment_mode = 'workshop'
        AND (
          (o.driver_id = $3 AND o.status = 'in_transit' AND o.pickup_in_van_at IS NULL)
          OR (o.delivery_driver_id = $3 AND o.status = 'out_for_delivery'
              AND o.delivered_at IS NULL AND o.return_handed_at IS NULL)
        )
      ORDER BY o.order_number`,
    [companyId, excludeOrderId, driverId],
  );
  return rows.map((r) => ({
    orderId: r.id,
    orderNumber: r.order_number,
    leg: r.leg,
    lat: r.lat == null ? null : Number(r.lat),
    lng: r.lng == null ? null : Number(r.lng),
  }));
}

export async function findActiveStopRow(
  manager: EntityManager,
  companyId: string,
  driverId: string,
  excludeOrderId: string | null = null,
): Promise<ActiveStopRow | null> {
  return (await findActiveStopRows(manager, companyId, driverId, excludeOrderId))[0] ?? null;
}
