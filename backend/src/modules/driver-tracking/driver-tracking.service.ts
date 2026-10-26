import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThan, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { TenantService } from '../../common/services/tenant.service';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import { businessDayEdge } from '../../common/utils/date-range.util';
import { Company } from '../../entities/company.entity';
import { DriverLocationPoint } from '../../entities/driver-location-point.entity';
import { User } from '../../entities/user.entity';
import { OrderQueryService } from '../orders/order-query.service';
import { VehicleTrackingService } from './vehicle-tracking.service';
import { RoutingService } from './routing.service';
import type { LatLng, RouteLeg } from './routing-rules';
import {
  DRIVER_TRACK_DISTANCE_M,
  DRIVER_TRACK_INTERVAL_SEC,
  DRIVER_TRACK_RETENTION_DAYS,
  type RawTrackPoint,
  acceptTrackBatch,
  sanitizeTrackPoints,
  trackDistanceKm,
} from './driver-tracking-rules';

@Injectable()
export class DriverTrackingService {
  constructor(
    @InjectRepository(DriverLocationPoint)
    private readonly pointRepo: Repository<DriverLocationPoint>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly orderQuery: OrderQueryService,
    private readonly tenant: TenantService,
    private readonly vehicles: VehicleTrackingService,
    private readonly routing: RoutingService,
  ) {}

  /**
   * Telefon so'raydi: hozir kuzatish kerakmi. Telefon o'zi hal QILMAYDI —
   * qaror serverda (buyurtma holati shu yerda), ilova faqat bajaradi.
   * Haydovchi ishlayotgan trackerli mashinada bo'lsa — yo'q: joyni tracker
   * beradi; tracker 15 daqiqa jim qolsa telefon zaxira bo'lib yoqiladi.
   */
  async status(userId: string) {
    const companyId = this.tenant.requireCompanyId();
    const [orders, covered] = await Promise.all([
      this.orderQuery.driverRoadOrders(userId),
      this.vehicles.coversDriver(companyId, userId),
    ]);
    return {
      // Ishlayotgan trackerli mashinada bo'lsa telefon jim — joyni tracker beradi.
      track: orders.length > 0 && !covered,
      intervalSec: DRIVER_TRACK_INTERVAL_SEC,
      distanceM: DRIVER_TRACK_DISTANCE_M,
    };
  }

  /** Telefondan kelgan nuqtalar. Yo'lda bo'lmasa yozilmaydi (shaxsiy vaqt). */
  async ingest(userId: string, raw: RawTrackPoint[]) {
    const companyId = this.tenant.requireCompanyId();
    const points = sanitizeTrackPoints(raw, new Date());
    // Joyni mashina trackeri bersa telefon nuqtalari yozilmaydi — bitta odam,
    // bitta manba (eski ilova yoki kechikib kelgan navbat yuborsa ham).
    if (await this.vehicles.coversDriver(companyId, userId)) return { track: false, saved: 0 };
    const orders = await this.orderQuery.driverRoadOrders(userId);
    const onRoad = orders.length > 0;
    if (points.length === 0) return { track: onRoad, saved: 0 };

    const last = onRoad
      ? null
      : await this.pointRepo.findOne({
          where: { companyId, userId },
          order: { recordedAt: 'DESC' },
          select: ['id', 'recordedAt'],
        });
    const accepted = acceptTrackBatch({
      onRoad,
      lastStoredAt: last?.recordedAt ?? null,
      firstPointAt: points[0].recordedAt,
    });
    if (!accepted) return { track: false, saved: 0 };

    await this.pointRepo.insert(
      points.map((p) => ({ ...p, companyId, userId })),
    );
    return { track: onRoad, saved: points.length };
  }

  /**
   * Jonli xarita: korxonaning faol haydovchilari, oxirgi joyi (bugun) va
   * hozirgi yo'ldagi buyurtmalari. Joyi yo'q haydovchi ham ro'yxatda
   * qoladi — rahbar «nega ko'rinmayapti?» degan savolga javobni ko'rsin.
   * Mashinalar (GPS tracker) alohida ro'yxat: ular 24 soat kuzatiladi.
   */
  async live() {
    const companyId = this.tenant.requireCompanyId();
    const dayStart = businessDayEdge(new Date(), 'start')!;
    const [drivers, lastRows, company, vehicles] = await Promise.all([
      this.userRepo.find({
        where: { companyId, role: UserRole.DRIVER, isActive: true },
        select: ['id', 'fullName', 'phone', 'avatarUrl'],
        order: { fullName: 'ASC' },
      }),
      this.pointRepo
        .createQueryBuilder('p')
        .distinctOn(['p.userId'])
        .where('p.companyId = :companyId', { companyId })
        .andWhere('p.recordedAt >= :dayStart', { dayStart })
        .orderBy('p.userId')
        .addOrderBy('p.recordedAt', 'DESC')
        .getMany(),
      this.pointRepo.manager.findOne(Company, {
        where: { id: companyId },
        select: ['id', 'name', 'attendanceRules'],
      }),
      this.vehicles.liveRows(companyId),
    ]);

    const lastBy = new Map(lastRows.map((p) => [p.userId, p]));
    const items = await Promise.all(
      drivers.map(async (d) => {
        const last = lastBy.get(d.id) ?? null;
        const orders = await this.orderQuery.driverRoadOrders(d.id);
        return {
          id: d.id,
          fullName: d.fullName,
          phone: d.phone,
          avatarUrl: d.avatarUrl,
          onRoad: orders.length > 0,
          orders,
          last: last
            ? {
                lat: last.lat,
                lng: last.lng,
                accuracy: last.accuracy,
                speed: last.speed,
                recordedAt: last.recordedAt.toISOString(),
              }
            : null,
        };
      }),
    );

    const workshop = company
      ? resolveAttendanceRules(company.attendanceRules).location
      : null;

    // Yo'ldagi har buyurtma: haydovchi (yoki u haydayotgan mashina) joyidan
    // mijozgacha yo'l bo'ylab km va daqiqa — BITTA so'rov bilan.
    const where = this.positionsOf(items, vehicles);
    const legs: { order: { eta?: RouteLeg | null }; from: LatLng; to: LatLng }[] = [];
    for (const d of items) {
      const from = where.get(d.id);
      for (const o of d.orders as ({ eta?: RouteLeg | null } & (typeof d.orders)[number])[]) {
        o.eta = null;
        if (!from || o.customerLat == null || o.customerLng == null) continue;
        legs.push({ order: o, from, to: { lat: o.customerLat, lng: o.customerLng } });
      }
    }
    if (legs.length > 0) {
      const sources = uniquePoints(legs.map((l) => l.from));
      const dests = uniquePoints(legs.map((l) => l.to));
      const m = await this.routing.matrix(sources.list, dests.list);
      for (const l of legs) {
        l.order.eta = m[sources.index(l.from)][dests.index(l.to)];
      }
    }

    return {
      company: {
        name: company?.name ?? '',
        location: workshop ? { lat: workshop.lat, lng: workshop.lng } : null,
      },
      drivers: items,
      vehicles,
      pool: await this.orderQuery.dispatchPoolOrders(),
    };
  }

  /**
   * Haydovchi hozir qayerda: mashinada bo'lsa — mashinaning joyi (tracker,
   * jim bo'lsa telefon zaxirasi), aks holda telefonining bugungi nuqtasi.
   * Xarita bilan bir xil qoida (`vehiclePosition`).
   */
  private positionsOf(
    drivers: { id: string; last: LatLng | null }[],
    vehicles: Awaited<ReturnType<VehicleTrackingService['liveRows']>>,
  ): Map<string, LatLng> {
    const out = new Map<string, LatLng>();
    for (const d of drivers) if (d.last) out.set(d.id, { lat: d.last.lat, lng: d.last.lng });
    for (const v of vehicles) {
      const pos = v.phoneFallback ?? v.last;
      if (v.driver && pos) out.set(v.driver.id, { lat: pos.lat, lng: pos.lng });
    }
    return out;
  }

  /**
   * Navbatdagi buyurtmaga eng yaqin BO'SH haydovchilar (yo'lda buyurtmasi
   * yo'q, joyi ma'lum) — yo'l bo'ylab, eng yaqini birinchi. Dispetcher
   * «kimni yuboray?» degan savolga xaritadan javob oladi.
   */
  async nearestFree(orderId: string) {
    const live = await this.live();
    const order = live.pool.find((o) => o.id === orderId);
    if (!order) throw new NotFoundException('Buyurtma navbatda topilmadi');
    if (order.customerLat == null || order.customerLng == null) return { drivers: [] };
    const where = this.positionsOf(live.drivers, live.vehicles);
    const free = live.drivers.filter((d) => !d.onRoad && where.has(d.id));
    if (free.length === 0) return { drivers: [] };
    const to = { lat: order.customerLat, lng: order.customerLng };
    const m = await this.routing.matrix(free.map((d) => where.get(d.id)!), [to]);
    const vehicleBy = new Map(
      live.vehicles.filter((v) => v.driver).map((v) => [v.driver!.id, v]),
    );
    return {
      drivers: free
        .map((d, i) => ({
          id: d.id,
          fullName: d.fullName,
          phone: d.phone,
          vehicle: vehicleBy.get(d.id)
            ? { id: vehicleBy.get(d.id)!.id, name: vehicleBy.get(d.id)!.name, plateNumber: vehicleBy.get(d.id)!.plateNumber }
            : null,
          eta: m[i][0],
        }))
        .sort((a, b) => a.eta.minutes - b.eta.minutes || a.eta.km - b.eta.km)
        .slice(0, 5),
    };
  }

  /** Haydovchining bir kunlik yo'li (Toshkent biznes kuni) va yurgan masofasi. */
  async history(userId: string, date: string) {
    const companyId = this.tenant.requireCompanyId();
    const from = businessDayEdge(date, 'start');
    const to = businessDayEdge(date, 'end');
    if (!from || !to) throw new BadRequestException("Sana noto'g'ri");
    const driver = await this.userRepo.findOne({
      where: { id: userId, companyId },
      select: ['id', 'fullName', 'role'],
    });
    if (!driver) throw new NotFoundException('Xodim topilmadi');

    const points = await this.pointRepo.find({
      where: { companyId, userId, recordedAt: Between(from, to) },
      order: { recordedAt: 'ASC' },
      select: ['lat', 'lng', 'accuracy', 'speed', 'recordedAt'],
    });
    return {
      driver: { id: driver.id, fullName: driver.fullName },
      date,
      distanceKm: trackDistanceKm(points),
      firstAt: points[0]?.recordedAt.toISOString() ?? null,
      lastAt: points.at(-1)?.recordedAt.toISOString() ?? null,
      points: points.map((p) => ({
        lat: p.lat,
        lng: p.lng,
        accuracy: p.accuracy,
        recordedAt: p.recordedAt.toISOString(),
      })),
    };
  }

  /**
   * Haydovchining O‘Z xaritası. Asosiysi — ochiq vazifalardagi mijoz
   * nuqtalari (GPS shart emas). Mashina/telefon joyi bo‘lsa qo‘shimcha.
   * Ofis `live` emas: faqat o‘zi, boshqa haydovchilar yo‘q.
   */
  async myMap(userId: string) {
    const companyId = this.tenant.requireCompanyId();
    const dayStart = businessDayEdge(new Date(), 'start')!;
    const [orders, vehicles, company, lastPhone] = await Promise.all([
      this.orderQuery.driverMapOrders(userId),
      this.vehicles.liveRows(companyId),
      this.pointRepo.manager.findOne(Company, {
        where: { id: companyId },
        select: ['id', 'name', 'attendanceRules'],
      }),
      this.pointRepo.findOne({
        where: { companyId, userId, recordedAt: Between(dayStart, new Date()) },
        order: { recordedAt: 'DESC' },
      }),
    ]);
    const vehicle = vehicles.find((v) => v.driver?.id === userId) ?? null;
    const vehiclePos = vehicle
      ? (vehicle.phoneFallback ?? vehicle.last)
      : null;
    // Mashina joyi bor — telefon nuqtasi kerak emas (ikki belgi chalkashtiradi).
    const phone =
      !vehiclePos && lastPhone
        ? {
            lat: lastPhone.lat,
            lng: lastPhone.lng,
            recordedAt: lastPhone.recordedAt.toISOString(),
          }
        : null;
    const workshop = company
      ? resolveAttendanceRules(company.attendanceRules).location
      : null;
    const withPin = orders.filter(
      (o) => o.customerLat != null && o.customerLng != null,
    );
    return {
      company: {
        location: workshop ? { lat: workshop.lat, lng: workshop.lng } : null,
      },
      vehicle,
      phone,
      stops: withPin,
      missingCoords: orders.length - withPin.length,
    };
  }

  /** Muddati o'tgan nuqtalar — barcha korxonalar bo'yicha bitta so'rov. */
  async purgeExpired(): Promise<number> {
    const cutoff = new Date(Date.now() - DRIVER_TRACK_RETENTION_DAYS * 86_400_000);
    const res = await this.pointRepo.delete({ recordedAt: LessThan(cutoff) });
    return res.affected ?? 0;
  }
}

/** Takrorsiz nuqtalar ro'yxati va nuqta → indeks (bitta matritsa so'rovi uchun). */
function uniquePoints(points: LatLng[]) {
  const key = (p: LatLng) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
  const at = new Map<string, number>();
  const list: LatLng[] = [];
  for (const p of points) {
    if (!at.has(key(p))) {
      at.set(key(p), list.length);
      list.push(p);
    }
  }
  return { list, index: (p: LatLng) => at.get(key(p))! };
}
