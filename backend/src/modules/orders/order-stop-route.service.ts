import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import { Company } from '../../entities/company.entity';
import { RoutingService } from '../driver-tracking/routing.service';
import {
  minutesCostMatrix,
  planTimedRoute,
  type LatLng,
} from '../driver-tracking/routing-rules';

/** Reys optimallashtirishda haydovchi joyi shu yoshgacha ishonchli. */
const OPTIMIZE_DRIVER_FIX_MAX_AGE_MS = 4 * 60 * 60_000;

/** Tartiblanadigan manzil — buyurtma va uning xaritadagi nuqtasi. */
export interface RouteStopInput {
  id: string;
  orderNumber: number;
  /** Mijoz bilan kelishilgan vaqt (olib ketish yoki yetkazish). */
  scheduledAt: Date | null;
  lat: string | number | null;
  lng: string | number | null;
}

export interface RouteLateStop {
  orderId: string;
  orderNumber: number;
  scheduledAt: string;
  etaAt: string;
}

/**
 * Haydovchi reysining «Optimal tartib»i — olib kelish ham, yetkazish ham
 * SHU bitta qoidadan (`planTimedRoute`): yo'l bo'ylab vaqt (OSRM yoki
 * taxmin), boshlanish — haydovchining joyi, bo'lmasa sex; kelishilgan vaqt
 * qat'iy. Pinsiz manzillar oxirida avvalgi tartibda qoladi (ularni taxmin
 * qilib yolg'on yo'l qurmaslik).
 */
@Injectable()
export class OrderStopRouteService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly routing: RoutingService,
  ) {}

  /** `stops` — joriy tartibda; javob — yangi tartib va ulgurmaydiganlar. */
  async plan(
    companyId: string,
    driverId: string,
    stops: RouteStopInput[],
  ): Promise<{ orderedIds: string[]; late: RouteLateStop[] }> {
    const withPin: Array<{
      id: string;
      orderNumber: number;
      scheduledAt: Date | null;
      point: LatLng;
    }> = [];
    const withoutPin: string[] = [];
    for (const s of stops) {
      const lat = Number(s.lat);
      const lng = Number(s.lng);
      if (
        s.lat != null &&
        s.lng != null &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        !(lat === 0 && lng === 0)
      ) {
        withPin.push({
          id: s.id,
          orderNumber: s.orderNumber,
          scheduledAt: s.scheduledAt ? new Date(s.scheduledAt) : null,
          point: { lat, lng },
        });
      } else {
        withoutPin.push(s.id);
      }
    }

    if (withPin.length < 2) {
      throw new BadRequestException(
        'Optimal tartib uchun kamida 2 ta manzilda xarita nuqtasi bo‘lishi kerak',
      );
    }

    const points = withPin.map((s) => s.point);
    const legs = await this.routing.matrix(points, points);
    const cost = minutesCostMatrix(legs);

    const start = await this.startPoint(companyId, driverId);
    let startCost: number[] | null = null;
    if (start) {
      const startLegs = await this.routing.matrix([start], points);
      startCost = (startLegs[0] ?? []).map((leg) => leg.minutes);
    }

    // Mijoz bilan kelishilgan vaqt — tartibning qat'iy qismi.
    const now = Date.now();
    const plan = planTimedRoute(
      cost,
      startCost,
      withPin.map((w) =>
        w.scheduledAt ? (w.scheduledAt.getTime() - now) / 60_000 : null,
      ),
    );
    return {
      orderedIds: [...plan.order.map((i) => withPin[i].id), ...withoutPin],
      // Kelishilgan vaqtga ulgurmaydiganlar — haydovchi mijozga oldindan aytsin.
      late: plan.late.map((i) => ({
        orderId: withPin[i].id,
        orderNumber: withPin[i].orderNumber,
        scheduledAt: withPin[i].scheduledAt!.toISOString(),
        etaAt: new Date(now + plan.arrival[i] * 60_000).toISOString(),
      })),
    };
  }

  /**
   * Haydovchi qayerdan boshlaydi: hozir haydayotgan mashinaning trackeri →
   * telefoni (ikkalasi 4 soatgacha) → sex. Trackerli mashinada telefon
   * kuzatuvi jim (`vehicleCoversDriver`), shuning uchun mashina birinchi.
   */
  private async startPoint(
    companyId: string,
    driverId: string,
  ): Promise<LatLng | null> {
    const fixes: Array<{ lat: number; lng: number; at: Date }> =
      await this.dataSource.query(
        `(SELECT v.last_lat AS lat, v.last_lng AS lng, v.last_fix_at AS at
            FROM vehicle_assignments a
            JOIN vehicles v ON v.id = a.vehicle_id
           WHERE a.company_id = $1 AND a.driver_id = $2 AND a.ended_at IS NULL
             AND v.last_fix_at IS NOT NULL
           LIMIT 1)
         UNION ALL
         (SELECT lat, lng, recorded_at AS at
            FROM driver_location_points
           WHERE company_id = $1 AND user_id = $2
           ORDER BY recorded_at DESC
           LIMIT 1)`,
        [companyId, driverId],
      );
    for (const fix of fixes) {
      const age = Date.now() - new Date(fix.at).getTime();
      const lat = Number(fix.lat);
      const lng = Number(fix.lng);
      if (
        age <= OPTIMIZE_DRIVER_FIX_MAX_AGE_MS &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        !(lat === 0 && lng === 0)
      ) {
        return { lat, lng };
      }
    }

    const company = await this.dataSource.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'attendanceRules'],
    });
    const loc = company
      ? resolveAttendanceRules(company.attendanceRules).location
      : null;
    if (!loc) return null;
    return { lat: loc.lat, lng: loc.lng };
  }
}
