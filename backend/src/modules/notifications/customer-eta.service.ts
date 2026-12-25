import {
  orderPinSql,
  resolveOrderServiceLocation,
} from '../../common/utils/order-service-address.util';
import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { OrderFulfillmentMode } from '../../common/enums';
import { RoutingService } from '../driver-tracking/routing.service';
import type { LatLng, RouteLeg } from '../driver-tracking/routing-rules';
import { Order } from '../../entities/order.entity';
import {
  CUSTOMER_ETA_FIX_MAX_AGE_MS,
  accumulateDeliveryEta,
  canPromiseDirectEta,
  parseCustomerCoord,
} from './customer-eta';
import { effectiveDeliveryStopRank } from '../orders/delivery-route';

/**
 * Mijozga «yo‘lga chiqdi» xabaridagi yo‘l taxmini — xaritadagi hisob bilan
 * bir manba. Yetkazishda reys tartibi bo‘yicha zanjir (oldingi manzillar +
 * kutish); olib kelish/joyida — faqat yagona ochiq manzil. Koordinata/joy
 * yo‘q bo‘lsa jim — ism/telefon qoladi.
 */
@Injectable()
export class CustomerEtaService {
  private readonly logger = new Logger(CustomerEtaService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly routing: RoutingService,
  ) {}

  async forOrder(
    order: Order,
    driverId: string | null | undefined,
  ): Promise<RouteLeg | null> {
    if (!driverId) return null;
    const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    const delivery =
      !onSite &&
      (order.deliveryEnRouteAt != null || order.workshopReleasedAt != null);

    if (delivery) {
      return this.forDeliveryChain(order, driverId);
    }

    if (!(await this.mayPromiseDirectEta(order, driverId, onSite))) {
      return null;
    }
    const place = resolveOrderServiceLocation(order, order.customer);
    const to = parseCustomerCoord(place.locationLat, place.locationLng);
    if (!to) return null;
    const from = await this.driverFix(order.companyId, driverId);
    if (!from) return null;
    try {
      const [[leg]] = await this.routing.matrix([from], [to]);
      return leg ?? null;
    } catch (err) {
      this.logger.warn(`Mijoz yo‘l taxmini hisoblanmadi: ${String(err)}`);
      return null;
    }
  }

  /**
   * Haydovchi → 1-manzil → … → shu buyurtma. Oradagi manzilda koordinata
   * yo‘q bo‘lsa zanjir uziladi — raqam aytilmaydi (yolg‘on bo‘lardi).
   */
  private async forDeliveryChain(
    order: Order,
    driverId: string,
  ): Promise<RouteLeg | null> {
    const rows: Array<{
      id: string;
      delivery_stop_rank: number | null;
      lat: string | null;
      lng: string | null;
    }> = await this.db.query(
      `SELECT o.id, o.delivery_stop_rank,
              ${orderPinSql('lat')} AS lat,
              ${orderPinSql('lng')} AS lng
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
        WHERE o.company_id = $1
          AND o.delivery_driver_id = $2
          AND o.delivered_at IS NULL
          AND o.workshop_released_at IS NOT NULL`,
      [order.companyId, driverId],
    );
    if (rows.length === 0) return null;

    const sorted = [...rows].sort(
      (a, b) =>
        effectiveDeliveryStopRank(a.delivery_stop_rank) -
        effectiveDeliveryStopRank(b.delivery_stop_rank),
    );
    const targetIdx = sorted.findIndex((r) => r.id === order.id);
    if (targetIdx < 0) return null;

    const points: LatLng[] = [];
    for (let i = 0; i <= targetIdx; i++) {
      const coord = parseCustomerCoord(sorted[i].lat, sorted[i].lng);
      if (!coord) return null;
      points.push(coord);
    }

    const from = await this.driverFix(order.companyId, driverId);
    if (!from) return null;

    try {
      const chain: LatLng[] = [from, ...points];
      const sources = chain.slice(0, -1);
      const dests = chain.slice(1);
      const matrix = await this.routing.matrix(sources, dests);
      const legs: RouteLeg[] = [];
      for (let i = 0; i < sources.length; i++) {
        const leg = matrix[i]?.[i];
        if (!leg) return null;
        legs.push(leg);
      }
      return accumulateDeliveryEta(legs);
    } catch (err) {
      this.logger.warn(`Reys yo‘l taxmini hisoblanmadi: ${String(err)}`);
      return null;
    }
  }

  /** Olib kelish / joyida — faqat boshqa ochiq manzil bo‘lmaganda. */
  private async mayPromiseDirectEta(
    order: Order,
    driverId: string,
    onSite: boolean,
  ): Promise<boolean> {
    if (onSite) {
      const rows: Array<{ n: string }> = await this.db.query(
        `SELECT COUNT(*)::text AS n FROM orders o
          WHERE o.company_id = $1
            AND o.id <> $2
            AND o.on_site_washer_id = $3
            AND o.fulfillment_mode = 'on_site'
            AND o.status = 'in_transit'
            AND o.pickup_en_route_at IS NOT NULL`,
        [order.companyId, order.id, driverId],
      );
      return canPromiseDirectEta(Number(rows[0]?.n ?? 0));
    }

    const rows: Array<{ n: string }> = await this.db.query(
      `SELECT COUNT(*)::text AS n FROM orders o
        WHERE o.company_id = $1
          AND o.id <> $2
          AND o.driver_id = $3
          AND o.picked_up_at IS NULL
          AND (
            o.pickup_en_route_at IS NOT NULL
            OR o.pickup_in_van_at IS NOT NULL
          )`,
      [order.companyId, order.id, driverId],
    );
    return canPromiseDirectEta(Number(rows[0]?.n ?? 0));
  }

  /** Haydovchi telefonining bugungi oxirgi nuqtasi (yangi bo‘lsa). */
  private async driverFix(
    companyId: string,
    driverId: string,
  ): Promise<{ lat: number; lng: number } | null> {
    const rows: Array<{ lat: number; lng: number; recorded_at: Date }> =
      await this.db.query(
        `SELECT lat, lng, recorded_at
           FROM driver_location_points
          WHERE company_id = $1 AND user_id = $2
          ORDER BY recorded_at DESC
          LIMIT 1`,
        [companyId, driverId],
      );
    const row = rows[0];
    if (!row) return null;
    const at = new Date(row.recorded_at).getTime();
    if (Date.now() - at > CUSTOMER_ETA_FIX_MAX_AGE_MS) return null;
    const lat = Number(row.lat);
    const lng = Number(row.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  }
}
