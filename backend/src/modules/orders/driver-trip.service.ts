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
  pauseMinutesLeft,
  TRIP_PAUSE_REASONS,
  TRIP_PAUSE_TOTAL_MAX_MINUTES,
  tripMode,
} from './trip-rules';
import { loadOrInferTripState, loadTripState } from './trip-state.query';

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
    const state = await loadOrInferTripState(this.dataSource.manager, companyId, user.userId);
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
    const state = await this.requireTrip(companyId, user.userId);
    await this.dataSource.transaction(async (manager) => {
      await this.closePause(manager, state.id);
      await manager.insert(DriverTripPause, {
        companyId,
        tripId: state.id,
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
    return this.current(user);
  }

  /** «Mashina to'ldi — sexga qaytaman»: qolgan mijozlar keyingi safarga. */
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
   * Sexda topshirilgach yoki oxirgi yetkazishdan keyin — mashinada hech narsa
   * qolmagan bo'lsa safar yopiladi. Mashinada: yo'ldagi yoki olingan olib
   * kelish, sexdan berilgan va topshirilmagan yetkazish.
   */
  async endIfVanEmpty(companyId: string, driverId: string) {
    const rows: { n: string }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS n FROM orders
        WHERE company_id = $1 AND fulfillment_mode = 'workshop'
          AND ((driver_id = $2 AND status = 'in_transit')
            OR (delivery_driver_id = $2 AND workshop_released_at IS NOT NULL
                AND delivered_at IS NULL AND return_handed_at IS NULL))`,
      [companyId, driverId],
    );
    if (Number(rows[0]?.n ?? 0) > 0) return;
    const open = await this.trips.findOne({ where: { companyId, driverId, endedAt: IsNull() } });
    if (!open) return;
    await this.dataSource.transaction(async (manager) => {
      await this.closePause(manager, open.id);
      await manager.update(DriverTrip, { id: open.id }, { endedAt: new Date(), endReason: 'handover' });
    });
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
