import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DriverTrackingService } from './driver-tracking.service';
import { OrderVisitService } from './order-visit.service';
import { VehicleZoneService } from './vehicle-zone.service';
import { VehicleAssignmentService } from './vehicle-assignment.service';
import { VehicleReportService } from './vehicle-report.service';
import { VehicleTrackingService } from './vehicle-tracking.service';

/** Muddati o'tgan joy nuqtalarini kechasi tozalaydi. */
@Injectable()
export class DriverTrackingScheduler {
  private readonly logger = new Logger(DriverTrackingScheduler.name);

  constructor(
    private readonly tracking: DriverTrackingService,
    private readonly vehicles: VehicleTrackingService,
    private readonly reports: VehicleReportService,
    private readonly visits: OrderVisitService,
    private readonly zones: VehicleZoneService,
    private readonly assignments: VehicleAssignmentService,
  ) {}

  /** Yo'ldagi haydovchi mijozga yetib keldimi — jonli (yetkazishda mijozga xabar). */
  @Cron(CronExpression.EVERY_MINUTE)
  async liveVisits(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      await this.visits.scanLive();
    } catch (err) {
      this.logger.error(`Jonli tashrif tekshiruvi xatoligi: ${String(err)}`);
    }
  }

  /** Tugagan bosqichlar — nuqtalardan aniq tashrif va «oldim» paytidagi masofa. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async finalizeVisits(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const n = await this.visits.finalizeDue();
      if (n) this.logger.log(`Tashriflar yakunlandi: ${n}`);
    } catch (err) {
      this.logger.error(`Tashrif yakuniy hisobi xatoligi: ${String(err)}`);
    }
  }

  /**
   * Tugagan kunlarni oylik hisobot uchun yig'adi — nuqtalar 30 kunda
   * o'chadi, yig'indi qoladi. Tozalashdan (03:00) OLDIN.
   */
  @Cron('30 1 * * *', { timeZone: 'Asia/Tashkent' })
  async materializeDays(): Promise<void> {
    try {
      const n = await this.reports.materializePending();
      if (n) this.logger.log(`Mashina kunlari yig'ildi: ${n}`);
    } catch (err) {
      this.logger.error(`Mashina kunlarini yig'ish xatoligi: ${String(err)}`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purge(): Promise<void> {
    try {
      const removed =
        (await this.tracking.purgeExpired()) + (await this.vehicles.purgeExpired());
      if (removed) this.logger.log(`Eski joy nuqtalari o'chirildi: ${removed}`);
    } catch (err) {
      this.logger.error(`Joy nuqtalarini tozalash xatoligi: ${String(err)}`);
    }
  }

  /** Uzoq jim qolgan trackerlar haqida xabar (bitta jimlikka bitta). */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async offlineTrackers(): Promise<void> {
    try {
      await this.vehicles.notifyOfflineTrackers();
    } catch (err) {
      this.logger.error(`Oflayn trackerlar tekshiruvi xatoligi: ${String(err)}`);
    }
  }

  /** Kechqurun «Baza» hududidan tashqarida qolgan mashinalar — korxonaga kuniga bitta. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async notReturned(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const n = await this.zones.notifyNotReturned();
      if (n) this.logger.log(`«Bazaga qaytmadi» xabari: ${n} korxona`);
    } catch (err) {
      this.logger.error(`Bazaga qaytish tekshiruvi xatoligi: ${String(err)}`);
    }
  }

  /** Muddati o'tgan mashina so'rovlari — so'ragan haydovchiga «javob bo'lmadi». */
  @Cron(CronExpression.EVERY_MINUTE)
  async expireHandoverRequests(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      await this.assignments.expireRequests();
    } catch (err) {
      this.logger.error(`Mashina so'rovlari muddati xatoligi: ${String(err)}`);
    }
  }

  /** Kechadan ochiq qolgan haydash navbatlarini o'sha kun oxirida yopadi. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async closeStaleAssignments(): Promise<void> {
    try {
      const closed = await this.assignments.closeStaleAssignments();
      if (closed) this.logger.log(`Kechadan ochiq qolgan navbatlar yopildi: ${closed}`);
    } catch (err) {
      this.logger.error(`Navbatlarni yopish xatoligi: ${String(err)}`);
    }
  }
}
