import { BadRequestException, Injectable } from '@nestjs/common';
import { startDriverDuty } from '../driver-tracking/driver-duty';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { DriverTrip } from '../../entities/driver-trip.entity';
import { DriverTripPause } from '../../entities/driver-trip-pause.entity';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import {
  clampPauseMinutes,
  isTripOpenToday,
  pauseMinutesLeft,
  TRIP_PAUSE_REASONS,
  TRIP_PAUSE_TOTAL_MAX_MINUTES,
  tripMode,
  type TripState,
} from './trip-rules';
import {
  closeEmptyTrip,
  loadOrInferTripState,
  loadTripState,
  vanCargoCount,
} from './trip-state.query';

/**
 * Haydovchi SAFARI (`driver_trips`) — sexdan chiqib, qaytguncha. O'zi
 * boshlanadi (birinchi «Yo'ldaman» / «Yetkazishni boshlash» —
 * `ensureStarted` o'sha tranzaksiya ichida), mashina bo'shaganda o'zi
 * yopiladi (`endIfVanEmpty`). Haydovchi faqat ikki narsani aytadi:
 * TO'XTASH (sabab + taxminiy vaqt) va SEXGA QAYTISH («Mashina to'ldi»).
 * Reys taxmini shu holatni o'qiydi (`loadTripState`).
 */
@Injectable()
export class DriverTripService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    @InjectRepository(DriverTrip) private readonly trips: Repository<DriverTrip>,
    @InjectRepository(DriverTripPause) private readonly pauses: Repository<DriverTripPause>,
  ) {}

  /** Ekran uchun: safar holati, to'xtash va qolgan vaqt. */
  async current(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    return this.view(await loadOrInferTripState(this.dataSource.manager, companyId, user.userId));
  }

  /**
   * Faqat O'QISH — AI savoli uchun. `current` yozuvsiz safarni tiklaydi va
   * kechagisini yopadi: «qaysi mashinadaman?» degan savol safar ochib yuborardi.
   */
  async peek(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    return this.view(await loadTripState(this.dataSource.manager, companyId, user.userId));
  }

  private view(state: TripState | null) {
    if (!state) return { mode: 'plan' as const, trip: null };
    return {
      mode: tripMode(state),
      trip: {
        startedAt: state.startedAt,
        returningAt: state.returningAt,
        returnReason: state.returnReason ?? null,
        pause: state.pause
          ? { ...state.pause, minutesLeft: pauseMinutesLeft(state.pause) }
          : null,
      },
    };
  }

  /**
   * Yo'lga chiqishda — ochiq safar bo'lmasa ochadi. Kechagi yopilmagan
   * safar shu yerda yopiladi (`day_end`). Sexga qaytayotgan haydovchi yana
   * mijozga yo'l olsa — qaytish bekor (u fikrini o'zgartirgan).
   */
  async ensureStarted(manager: EntityManager, companyId: string, driverId: string) {
    const now = new Date();
    // Yo'lga chiqqan odam ishda — ish kuni o'zi ochiladi (yopilgan bo'lsa
    // qayta ochiladi: «Ishni tugatish» dan keyin yana mijozga yo'l oldi).
    await startDriverDuty(manager, companyId, driverId, now, 'trip');
    const state = await loadTripState(manager, companyId, driverId, now);
    if (state) {
      // Yo'lga chiqdi — to'xtash (yoqilg'i, tushlik …) o'zi tugaydi.
      if (state.pause) await this.closePause(manager, state.id);
      if (state.returningAt) {
        await manager.update(DriverTrip, { id: state.id }, { returningAt: null, returnReason: null });
      }
      return;
    }
    await manager.update(
      DriverTrip,
      { companyId, driverId, endedAt: IsNull() },
      { endedAt: now, endReason: 'day_end' },
    );
    await manager.insert(DriverTrip, { companyId, driverId, startedAt: now });
  }

  async pause(user: AuthUser, reason: string, minutes: number) {
    if (!(TRIP_PAUSE_REASONS as readonly string[]).includes(reason)) {
      throw new BadRequestException("To'xtash sababi noto'g'ri");
    }
    const companyId = this.tenantService.requireCompanyId();
    const state = await loadOrInferTripState(this.dataSource.manager, companyId, user.userId);
    await this.dataSource.transaction(async (manager) => {
      const tripId = state?.id ?? (await this.openForPause(manager, companyId, user.userId));
      await this.closePause(manager, tripId);
      await manager.insert(DriverTripPause, {
        companyId,
        tripId,
        driverId: user.userId,
        reason,
        plannedMinutes: clampPauseMinutes(minutes),
        startedAt: new Date(),
      });
    });
    return this.current(user);
  }

  /**
   * To'xtashni UZAYTIRISH — ta'mir rejadan uzoq cho'zildi: haydovchi
   * «yo'qolgan» bo'lib ko'rinmasin (`pauseStatus` → `overrun`).
   */
  async extendPause(user: AuthUser, minutes: number) {
    const companyId = this.tenantService.requireCompanyId();
    const state = await this.requireTrip(companyId, user.userId);
    if (!state.pause) throw new BadRequestException("Hozir to'xtash yo'q");
    const add = clampPauseMinutes(minutes);
    await this.dataSource.query(
      `UPDATE driver_trip_pauses
          SET planned_minutes = LEAST(planned_minutes + $2, $3)
        WHERE trip_id = $1 AND ended_at IS NULL`,
      [state.id, add, TRIP_PAUSE_TOTAL_MAX_MINUTES],
    );
    return this.current(user);
  }

  async resume(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const state = await this.requireTrip(companyId, user.userId);
    await this.closePause(this.dataSource.manager, state.id);
    await closeEmptyTrip(this.dataSource.manager, companyId, user.userId);
    return this.current(user);
  }

  /**
   * «Mashina to'ldi — sexga qaytaman»: qolgan mijozlar keyingi safarga.
   * Sabab «full» bo‘lsa controller olinmagan olib kelishlarni ozod qiladi
   * (`OrderIntakeService.releaseAutoPickupsAhead`) — tsikl bo‘lmasin.
   */
  async startReturn(user: AuthUser, reason: string | null = null) {
    const companyId = this.tenantService.requireCompanyId();
    const state = await this.requireTrip(companyId, user.userId);
    await this.dataSource.transaction(async (manager) => {
      await this.closePause(manager, state.id);
      await manager.update(DriverTrip, { id: state.id }, {
        returningAt: new Date(),
        returnReason: reason,
      });
    });
    return this.current(user);
  }

  async cancelReturn(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const state = await this.requireTrip(companyId, user.userId);
    await this.trips.update({ id: state.id }, { returningAt: null });
    return this.current(user);
  }

  /**
   * «Yo'ldaman» bekor qilindi va safarda hali hech narsa bajarilmagan —
   * safar yopiladi, haydovchi reys tuzish bosqichiga qaytadi. Aks holda u
   * sexda turib ham «Safarda» bo'lib qolardi.
   */
  async closeIfNotDeparted(companyId: string, driverId: string) {
    const open = await this.trips.findOne({ where: { companyId, driverId, endedAt: IsNull() } });
    if (!open || open.returningAt) return;
    const rows: { n: string }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS n FROM orders
        WHERE company_id = $1 AND fulfillment_mode = 'workshop'
          AND ((driver_id = $2 AND (status = 'in_transit' OR pickup_in_van_at >= $3))
            OR (delivery_driver_id = $2
                AND (status = 'out_for_delivery' OR delivered_at >= $3)))`,
      [companyId, driverId, open.startedAt],
    );
    if (Number(rows[0]?.n ?? 0) > 0) return;
    await this.dataSource.transaction(async (manager) => {
      await this.closePause(manager, open.id);
      await manager.update(DriverTrip, { id: open.id }, { endedAt: new Date(), endReason: 'cancelled' });
    });
  }

  /**
   * Sexda topshirilgach yoki oxirgi yetkazishdan keyin — mashinada hech narsa
   * qolmagan bo'lsa safar yopiladi. Mashinada: yo'ldagi yoki olingan olib
   * kelish, sexdan berilgan va topshirilmagan yetkazish.
   */
  async endIfVanEmpty(companyId: string, driverId: string) {
    if ((await vanCargoCount(this.dataSource.manager, companyId, driverId)) > 0) return;
    // Mashina bo'shadi — «Mashina to'ldi» belgisi keyingi yuklashga o'tmasin.
    await this.dataSource.query(
      `UPDATE users SET driver_route = driver_route - 'vanFull' - 'loadDone'
        WHERE id = $1 AND driver_route IS NOT NULL`,
      [driverId],
    );
    const open = await this.trips.findOne({ where: { companyId, driverId, endedAt: IsNull() } });
    if (!open) return;
    await this.dataSource.transaction(async (manager) => {
      await this.closePause(manager, open.id);
      await manager.update(DriverTrip, { id: open.id }, { endedAt: new Date(), endReason: 'handover' });
    });
  }

  /**
   * Yo'lga chiqmagan haydovchining to'xtashi (yoqilg'i, tushlik) — safar yozuvi
   * shu bilan ochiladi. Bugun ishni tugatgan haydovchiga ochilmaydi.
   */
  private async openForPause(manager: EntityManager, companyId: string, driverId: string) {
    const now = new Date();
    const closed: { ended_at: Date }[] = await manager.query(
      `SELECT ended_at FROM driver_trips
        WHERE company_id = $1 AND driver_id = $2 AND end_reason IN ('checkout', 'released')
        ORDER BY ended_at DESC LIMIT 1`,
      [companyId, driverId],
    );
    if (closed[0] && isTripOpenToday(new Date(closed[0].ended_at), now)) {
      throw new BadRequestException('Bugungi ish yakunlangan');
    }
    await manager.update(
      DriverTrip,
      { companyId, driverId, endedAt: IsNull() },
      { endedAt: now, endReason: 'day_end' },
    );
    const trip = await manager.save(manager.create(DriverTrip, { companyId, driverId, startedAt: now }));
    return trip.id;
  }

  private async requireTrip(companyId: string, driverId: string) {
    const state = await loadOrInferTripState(this.dataSource.manager, companyId, driverId);
    if (!state) {
      throw new BadRequestException(
        "Safar hali boshlanmagan — birinchi mijozga «Yo'ldaman» bosilganda boshlanadi",
      );
    }
    return state;
  }

  private async closePause(manager: EntityManager, tripId: string) {
    await manager.update(DriverTripPause, { tripId, endedAt: IsNull() }, { endedAt: new Date() });
  }
}
