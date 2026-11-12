import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import {
  isAttendanceTracked,
  workDateOf,
} from '../../common/settings/attendance-rules';
import {
  isBeforeOffers,
  isOffHoursOrder,
  lastOrdersFrom,
  resolveDispatchRules,
  type DispatchRules,
} from '../../common/settings/dispatch-rules';
import { timeWindowLabel } from '../../common/utils/time-window.util';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { carpetsInVan } from '../driver-tracking/vehicle-shift';
import {
  endDriverDuty,
  setDriverLastOrders,
  startDriverDuty,
  todayDriverDuty,
} from '../driver-tracking/driver-duty';
import { loadOrInferTripState } from '../orders/trip-state.query';
import { doneToday, shiftEnds } from './dispatch-day.queries';
import { OrderDispatchService } from './order-dispatch.service';

/** Vaqtdan tashqari ishga shuncha qolganda tugmalar ish kunisiz ham ochiq. */
const OFF_HOURS_WORK_LEAD_MINUTES = 4 * 60;

/**
 * Haydovchining ISH KUNI — «Ishni boshlash» / «Ishni tugatish», «Oxirgi
 * buyurtmalar» va «Hozir» tepasidagi qator (`GET /dispatch/duty/me`).
 * Taqsimlashdan (`OrderDispatchService`) ajratilgan: u ish kunini faqat
 * O'QIYDI (`isOnDuty`), bu servis esa haydovchining o'z amallarini bajaradi.
 */
@Injectable()
export class DriverDutyService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly dispatch: OrderDispatchService,
  ) {}

  /**
   * Bugungi ish kuni. `attendance` — korxonada davomat yoqilgan va haydovchi
   * davomatda: web ish kunini davomatning «Ishga keldim» i (yuz bilan)
   * orqali boshlaydi, ikki alohida tugma bo'lmasin. Mobilda belgilash ekrani
   * hali yo'q — u yerda oddiy tugma.
   */
  async myDuty(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const [found, company, me, trip] = await Promise.all([
      todayDriverDuty(this.dataSource.manager, user.userId),
      this.dataSource.getRepository(Company).findOne({
        where: { id: companyId },
        select: ['id', 'attendanceEnabled', 'dispatchRules'],
      }),
      this.dataSource.getRepository(User).findOne({
        where: { id: user.userId, companyId },
        select: ['id', 'role', 'attendanceSchedule'],
      }),
      loadOrInferTripState(this.dataSource.manager, companyId, user.userId),
    ]);
    // Safarda turgan, lekin ish kuni yozuvi yo'q (funksiyadan oldin yo'lga
    // chiqqan yoki yozilmay qolgan) — ish kuni safar boshidan tiklanadi.
    // Aks holda ekranda «Safarda» va «Ish kuningiz boshlanmagan» yonma-yon
    // turardi.
    const duty =
      trip && (!found || found.endedAt)
        ? await startDriverDuty(
            this.dataSource.manager,
            companyId,
            user.userId,
            found ? new Date() : trip.startedAt,
            'trip',
          )
        : found;
    const rules = resolveDispatchRules(company?.dispatchRules);
    const shift =
      (
        await shiftEnds(this.dataSource, companyId, [user.userId], new Date())
      ).get(user.userId) ?? null;
    const from = lastOrdersFrom(shift);
    const work = await this.driverWorkToday(companyId, user.userId);
    const van = await carpetsInVan(
      this.dataSource.manager,
      companyId,
      user.userId,
    );
    return {
      startedAt: duty?.startedAt?.toISOString() ?? null,
      endedAt: duty?.endedAt?.toISOString() ?? null,
      lastOrdersAt: duty?.lastOrdersAt?.toISOString() ?? null,
      /**
       * «Ishga keldim» bosilgan va ketish yozilmagan. Faqat shunda ish
       * tugatish davomatga olib boradi: ish kuni yo'lga chiqishdan ochilgan
       * bo'lsa u yerda ketish tugmasi yo'q, faqat «Ishga keldim» turadi.
       */
      checkedIn: await this.hasOpenCheckIn(companyId, user.userId),
      /** Vaqtdan tashqari ish: tugmalar ish kuni ochilmagan bo'lsa ham ochiq. */
      offHoursWork: await this.offHoursWork(companyId, user.userId, rules),
      /** Hali berilmayotgan bo'lsa — qachondan (avtomatik usulda). */
      offersFrom:
        rules.mode === 'auto' && isBeforeOffers(rules, new Date())
          ? rules.offersFrom
          : null,
      /** Borish vaqti — «vaqtdan tashqari» belgisi uchun. */
      visitStart: rules.from,
      visitEnd: rules.to,
      /** Mashinada qolgan gilamlar; `overnight` — kechadan beri. */
      vanOrders: van,
      /** Jadvalli (oylik/kunlik) haydovchining ish tugashi; erkinda `null`. */
      shiftEnd: shift?.toISOString() ?? null,
      lastOrdersFrom: from?.toISOString() ?? null,
      doneToday: work.done,
      openOrders: work.open,
      attendance:
        company?.attendanceEnabled === true &&
        !!me &&
        isAttendanceTracked(me.role, me.attendanceSchedule),
      dispatchMode: rules.mode,
    };
  }

  async startDuty(
    user: AuthUser,
    point: { lat: number; lng: number } | null = null,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    await startDriverDuty(
      this.dataSource.manager,
      companyId,
      user.userId,
      new Date(),
      'button',
      point,
    );
    return this.myDuty(user);
  }

  /** «Ishni tugatish» — «Ishdan ketdim» bilan bir xil: safar va mashina navbati yopiladi. */
  async endDuty(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction((m) =>
      endDriverDuty(m, companyId, user.userId, new Date(), 'button', true),
    );
    return this.myDuty(user);
  }

  /** «Oxirgi buyurtmalar» — oylikdagi haydovchiga ish tugashidan bir soat oldin. */
  async setLastOrders(user: AuthUser, on: boolean) {
    const companyId = this.tenantService.requireCompanyId();
    const now = new Date();
    if (on) {
      const shift =
        (await shiftEnds(this.dataSource, companyId, [user.userId], now)).get(
          user.userId,
        ) ?? null;
      const from = lastOrdersFrom(shift);
      if (from && now < from) {
        throw new BadRequestException('Ish vaqtingiz hali tugamagan');
      }
    }
    const row = await setDriverLastOrders(
      this.dataSource.manager,
      user.userId,
      now,
      on,
    );
    if (!row) throw new BadRequestException('Avval ishni boshlang');
    return this.myDuty(user);
  }

  /**
   * Haydovchiga biriktirilgan, vaqti yaqin vaqtdan tashqari buyurtma. Ish
   * kuni yopiq bo'lsa ham u borishi kerak: 02:00 dagi mijozga biriktirilgan
   * odam uydan chiqadi, davomatdagi «Ishga keldim» esa sexdan uzoqda rad
   * etiladi. Yo'lga chiqish ish kunini o'zi ochadi (`ensureStarted`).
   */
  private async offHoursWork(
    companyId: string,
    driverId: string,
    rules: DispatchRules,
  ) {
    const now = new Date();
    const held = [
      ...(await this.dispatch.queryCandidates(
        companyId,
        `o.driver_id = $2 AND o.status = 'pending' AND o.pickup_mode = 'driver'`,
        [driverId],
        'pickup',
      )),
      ...(await this.dispatch.queryCandidates(
        companyId,
        `o.delivery_driver_id = $2 AND o.status = 'ready_for_delivery' AND o.delivery_mode = 'driver'`,
        [driverId],
        'delivery',
      )),
    ];
    const next = held
      .filter(
        (c) =>
          c.window.at &&
          isOffHoursOrder(c.window, rules) &&
          c.window.at.getTime() - now.getTime() <=
            OFF_HOURS_WORK_LEAD_MINUTES * 60_000,
      )
      .sort((a, b) => a.window.at!.getTime() - b.window.at!.getTime())[0];
    return next
      ? {
          orderNumber: next.orderNumber,
          when: timeWindowLabel(next.window, 'uz', now),
        }
      : null;
  }

  private async hasOpenCheckIn(
    companyId: string,
    userId: string,
  ): Promise<boolean> {
    const rows: unknown[] = await this.dataSource.query(
      `SELECT 1 FROM attendance_records
        WHERE company_id = $1 AND user_id = $2 AND work_date = $3
          AND check_in_at IS NOT NULL AND check_out_at IS NULL`,
      [companyId, userId, workDateOf(new Date())],
    );
    return rows.length > 0;
  }

  /** Bugun bajargani va qo'lidagi ochiq buyurtmalar. */
  private async driverWorkToday(companyId: string, userId: string) {
    const done = await doneToday(
      this.dataSource,
      companyId,
      [userId],
      new Date(),
    );
    const rows: { n: number }[] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS n FROM orders
        WHERE company_id = $1 AND (
          (driver_id = $2 AND pickup_mode = 'driver' AND status IN ('pending', 'in_transit'))
          OR (delivery_driver_id = $2 AND delivery_mode = 'driver' AND delivered_at IS NULL
              AND status IN ('ready_for_delivery', 'out_for_delivery')))`,
      [companyId, userId],
    );
    return { done: done.get(userId) ?? 0, open: Number(rows[0]?.n) || 0 };
  }
}
