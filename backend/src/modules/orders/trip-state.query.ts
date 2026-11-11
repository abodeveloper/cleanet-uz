import type { EntityManager } from 'typeorm';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import {
  isTripOpenToday,
  PAUSE_MOVE_SPEED_MS,
  pauseMoveCheckFrom,
  pauseStatus,
  type TripState,
} from './trip-rules';

/**
 * Haydovchining BUGUNGI ochiq safari va ochiq to'xtashi — BITTA so'rov:
 * reys taxmini (`OrderStopRouteService`) ham, safar servisi ham shuni o'qiydi.
 */
export async function loadTripState(
  manager: EntityManager,
  companyId: string,
  driverId: string,
  now: Date = new Date(),
): Promise<(TripState & { id: string }) | null> {
  const rows: {
    id: string;
    started_at: Date;
    returning_at: Date | null;
    return_reason: string | null;
    reason: string | null;
    planned_minutes: number | null;
    pause_started_at: Date | null;
  }[] = await manager.query(
    `SELECT t.id, t.started_at, t.returning_at, t.return_reason,
            p.reason, p.planned_minutes, p.started_at AS pause_started_at
       FROM driver_trips t
       LEFT JOIN driver_trip_pauses p ON p.trip_id = t.id AND p.ended_at IS NULL
      WHERE t.company_id = $1 AND t.driver_id = $2 AND t.ended_at IS NULL
      LIMIT 1`,
    [companyId, driverId],
  );
  const r = rows[0];
  if (!r || !isTripOpenToday(new Date(r.started_at), now)) return null;
  return {
    id: r.id,
    startedAt: new Date(r.started_at),
    returningAt: r.returning_at ? new Date(r.returning_at) : null,
    returnReason: r.return_reason,
    pause:
      r.reason && r.pause_started_at
        ? {
            reason: r.reason,
            plannedMinutes: Number(r.planned_minutes),
            startedAt: new Date(r.pause_started_at),
          }
        : null,
  };
}

/**
 * Safar yozuvi yo'q, lekin haydovchi AMALDA yo'lda (olib kelishda yoki
 * yetkazishga chiqqan) — safar TIKLANADI. Sexda yuklangan gilam safar EMAS:
 * haydovchi hali sexda turibdi. Aks holda funksiyadan oldin yo'lga
 * chiqqan yoki yozuvi yo'qolgan haydovchida panel chiqmas, to'xtash va sexga
 * qaytishni belgilab bo'lmasdi (foydalanuvchi «safarni to'xtatish qani?»
 * deb topgan). Boshlanishi — bugungi birinchi yo'lga chiqish, bo'lmasa hozir.
 */
export async function loadOrInferTripState(
  manager: EntityManager,
  companyId: string,
  driverId: string,
  now: Date = new Date(),
): Promise<(TripState & { id: string }) | null> {
  const state = await loadTripState(manager, companyId, driverId, now);
  if (state) return settlePauseByMovement(manager, companyId, driverId, state);
  // Bugun ATAYLAB yopilgan safar («Ishdan ketdim», mashinani topshirish)
  // qayta TIKLANMAYDI — mashinada gilam qolgan bo'lsa ham. Gilam dispetcherga
  // «mashinada uzoq turibdi» bo'lib ko'rinadi, safar emas.
  const closed: { ended_at: Date }[] = await manager.query(
    `SELECT ended_at FROM driver_trips
      WHERE company_id = $1 AND driver_id = $2 AND end_reason IN ('checkout', 'released')
      ORDER BY ended_at DESC LIMIT 1`,
    [companyId, driverId],
  );
  if (closed[0] && businessDayKeyOf(new Date(closed[0].ended_at)) === businessDayKeyOf(now)) {
    return null;
  }
  const rows: { n: string; first: Date | null }[] = await manager.query(
    `SELECT COUNT(*) AS n,
            MIN(LEAST(COALESCE(pickup_en_route_at, workshop_released_at),
                      COALESCE(workshop_released_at, pickup_en_route_at))) AS first
       FROM orders
      WHERE company_id = $1 AND fulfillment_mode = 'workshop'
        AND ((driver_id = $2 AND status = 'in_transit')
          OR (delivery_driver_id = $2 AND status = 'out_for_delivery'
              AND delivered_at IS NULL AND return_handed_at IS NULL))`,
    [companyId, driverId],
  );
  if (Number(rows[0]?.n ?? 0) === 0) return null;
  const first = rows[0].first ? new Date(rows[0].first) : null;
  const startedAt = first && isTripOpenToday(first, now) ? first : now;
  // Kechagi yopilmagan safar — yopiladi (bitta ochiq safar qoidasi).
  await manager.query(
    `UPDATE driver_trips SET ended_at = now(), end_reason = 'day_end'
      WHERE company_id = $1 AND driver_id = $2 AND ended_at IS NULL`,
    [companyId, driverId],
  );
  await manager.query(
    `INSERT INTO driver_trips (company_id, driver_id, started_at) VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING`,
    [companyId, driverId, startedAt],
  );
  return loadTripState(manager, companyId, driverId, now);
}

/**
 * To'xtashdan keyin haydovchi YO'LGA TUSHDI (tracker yoki telefon, ≈11 km/soat
 * dan tez, rejalangan vaqt tugagach) — to'xtash o'zi tugaydi.
 * Aks holda «Davom etish» ni unutgan haydovchida reys vaqtlari bekorga surilib,
 * dispetcher ogohlantirishlari jim turardi.
 */
async function settlePauseByMovement(
  manager: EntityManager,
  companyId: string,
  driverId: string,
  state: TripState & { id: string },
): Promise<(TripState & { id: string }) | null> {
  if (!state.pause) return state;
  const moved = await firstMoveAfter(manager, companyId, driverId, pauseMoveCheckFrom(state.pause));
  if (!moved) return state;
  await manager.query(
    `UPDATE driver_trip_pauses SET ended_at = $2 WHERE trip_id = $1 AND ended_at IS NULL`,
    [state.id, moved],
  );
  await closeEmptyTrip(manager, companyId, driverId);
  return loadTripState(manager, companyId, driverId);
}

/** Birinchi harakat nuqtasi — haydovchi haydayotgan mashina yoki telefoni. */
export async function firstMoveAfter(
  manager: EntityManager,
  companyId: string,
  driverId: string,
  from: Date,
): Promise<Date | null> {
  if (from.getTime() > Date.now()) return null;
  const rows: { at: Date | null }[] = await manager.query(
    `SELECT MIN(at) AS at FROM (
       SELECT p.recorded_at AS at
         FROM vehicle_location_points p
         JOIN vehicle_assignments a ON a.vehicle_id = p.vehicle_id
          AND a.driver_id = $2 AND a.ended_at IS NULL
        WHERE p.company_id = $1 AND p.recorded_at > $3 AND p.speed >= $4
       UNION ALL
       SELECT recorded_at FROM driver_location_points
        WHERE company_id = $1 AND user_id = $2 AND recorded_at > $3 AND speed >= $4
     ) x`,
    [companyId, driverId, from, PAUSE_MOVE_SPEED_MS],
  );
  return rows[0]?.at ? new Date(rows[0].at) : null;
}

/** Ish amali (Yo'ldaman, Mashinaga oldim, Yetib keldim …) — to'xtash tugaydi. */
export async function endOpenPause(
  manager: EntityManager,
  companyId: string,
  driverId: string,
): Promise<void> {
  await manager.query(
    `UPDATE driver_trip_pauses SET ended_at = now()
      WHERE company_id = $1 AND driver_id = $2 AND ended_at IS NULL`,
    [companyId, driverId],
  );
}

/** Mashinadagi ish: yo'ldagi yoki olingan olib kelish, sexdan olingan yetkazish. */
export async function vanCargoCount(
  manager: EntityManager,
  companyId: string,
  driverId: string,
): Promise<number> {
  const rows: { n: string }[] = await manager.query(
    `SELECT COUNT(*) AS n FROM orders
      WHERE company_id = $1 AND fulfillment_mode = 'workshop'
        AND ((driver_id = $2 AND status = 'in_transit')
          OR (delivery_driver_id = $2 AND workshop_released_at IS NOT NULL
              AND delivered_at IS NULL AND return_handed_at IS NULL))`,
    [companyId, driverId],
  );
  return Number(rows[0]?.n ?? 0);
}

/** Mashinada turgan, sexga hali topshirilmagan olib kelishlar. */
export async function vanPickupCount(
  manager: EntityManager,
  companyId: string,
  driverId: string,
): Promise<number> {
  const rows: { n: string }[] = await manager.query(
    `SELECT COUNT(*) AS n FROM orders
      WHERE company_id = $1 AND fulfillment_mode = 'workshop' AND driver_id = $2
        AND status = 'in_transit' AND pickup_in_van_at IS NOT NULL`,
    [companyId, driverId],
  );
  return Number(rows[0]?.n ?? 0);
}

/**
 * Yuksiz to'xtash tugadi — safar yopiladi, ekran rejaga qaytadi: ertalab
 * yoki mashina bo'shagach yoqilg'iga chiqqan haydovchi yo'lda sanalmasin.
 * Sexga qaytish davom etsa tegilmaydi.
 */
export async function closeEmptyTrip(
  manager: EntityManager,
  companyId: string,
  driverId: string,
): Promise<void> {
  if ((await vanCargoCount(manager, companyId, driverId)) > 0) return;
  await manager.query(
    `UPDATE driver_trips SET ended_at = now(), end_reason = 'pause_only'
      WHERE company_id = $1 AND driver_id = $2 AND ended_at IS NULL AND returning_at IS NULL`,
    [companyId, driverId],
  );
}

/**
 * Haydovchi ishni TUGATDI — «Ishdan ketdim» (`checkout`) yoki mashinani
 * «Topshirish» (`released`): safar va to'xtash yopiladi, bugun qayta
 * tiklanmaydi. Oddiy SQL funksiya — davomat va mashina modullari buyurtma
 * modulini import qilolmaydi (aylanma bog'lanish).
 */
export async function endTripForDay(
  manager: EntityManager,
  companyId: string,
  driverId: string,
  reason: 'checkout' | 'released',
): Promise<void> {
  await endOpenPause(manager, companyId, driverId);
  await manager.query(
    `UPDATE driver_trips SET ended_at = now(), end_reason = $3
      WHERE company_id = $1 AND driver_id = $2 AND ended_at IS NULL`,
    [companyId, driverId, reason],
  );
}

/** Sexga qaytayotgan haydovchilar — dispetcher taxtasida sababi bilan. */
export async function returningTripsForCompany(
  manager: EntityManager,
  companyId: string,
  now: Date = new Date(),
): Promise<Map<string, { reason: string | null; at: string }>> {
  const rows: { driver_id: string; return_reason: string | null; returning_at: Date; started_at: Date }[] =
    await manager.query(
      `SELECT driver_id, return_reason, returning_at, started_at FROM driver_trips
        WHERE company_id = $1 AND ended_at IS NULL AND returning_at IS NOT NULL`,
      [companyId],
    );
  const out = new Map<string, { reason: string | null; at: string }>();
  for (const r of rows) {
    if (!isTripOpenToday(new Date(r.started_at), now)) continue;
    out.set(r.driver_id, { reason: r.return_reason, at: new Date(r.returning_at).toISOString() });
  }
  return out;
}

/**
 * Korxonadagi ochiq to'xtashlar — dispetcher taxtasi uchun. Yo'lga tushgan
 * haydovchining to'xtashi shu yerda ham yopiladi (haydovchi ilovasi ochiq
 * bo'lmasa ham taxta yolg'on «to'xtashda» demasin).
 */
export async function openPausesForCompany(
  manager: EntityManager,
  companyId: string,
  now: Date = new Date(),
): Promise<
  Map<string, {
    reason: string;
    plannedMinutes: number;
    elapsed: number;
    status: 'active' | 'overrun';
    startedAt: string;
  }>
> {
  const rows: {
    trip_id: string;
    driver_id: string;
    reason: string;
    planned_minutes: number;
    started_at: Date;
    trip_started_at: Date;
  }[] = await manager.query(
    `SELECT p.trip_id, p.driver_id, p.reason, p.planned_minutes, p.started_at,
            t.started_at AS trip_started_at
       FROM driver_trip_pauses p
       JOIN driver_trips t ON t.id = p.trip_id AND t.ended_at IS NULL
      WHERE p.company_id = $1 AND p.ended_at IS NULL`,
    [companyId],
  );
  const out = new Map<
    string,
    {
    reason: string;
    plannedMinutes: number;
    elapsed: number;
    status: 'active' | 'overrun';
    startedAt: string;
  }
  >();
  for (const r of rows) {
    if (!isTripOpenToday(new Date(r.trip_started_at), now)) continue;
    const startedAt = new Date(r.started_at);
    const plannedMinutes = Number(r.planned_minutes);
    const moved = await firstMoveAfter(
      manager,
      companyId,
      r.driver_id,
      pauseMoveCheckFrom({ plannedMinutes, startedAt }),
    );
    if (moved) {
      await manager.query(
        `UPDATE driver_trip_pauses SET ended_at = $2 WHERE trip_id = $1 AND ended_at IS NULL`,
        [r.trip_id, moved],
      );
      await closeEmptyTrip(manager, companyId, r.driver_id);
      continue;
    }
    const st = pauseStatus({ plannedMinutes, startedAt }, now);
    out.set(r.driver_id, {
      reason: r.reason,
      plannedMinutes,
      ...st,
      startedAt: startedAt.toISOString(),
    });
  }
  return out;
}
