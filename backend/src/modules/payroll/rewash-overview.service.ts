import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkLogRole, WorkLogStatus } from '../../common/enums';
import { RewashPenaltyMode } from '../../entities/payroll-settings.entity';
import { TenantService } from '../../common/services/tenant.service';
import {
  businessDateKey,
  businessMonthStartUtc,
} from '../../common/utils/business-time.util';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import {
  RewashRuleService,
  rewashCountFrom,
  ruleAtFrom,
  type ResolvedRewashRule,
} from './rewash-rule.service';
import { windowReturnCounts } from './rewash-window';
import {
  buildRewashOverview,
  rewashLimitFor,
  type RewashLogRow,
} from './rewash-overview';

/** Qayta yuvishga aloqador ish — jarima ham shu rollarga yoziladi. */
const REWASH_ROLES = [
  WorkLogRole.WASHER,
  WorkLogRole.PACKAGER,
  WorkLogRole.ON_SITE_WASHER,
];

interface RawRow {
  log_id: string;
  order_item_id: string;
  order_id: string;
  order_number: number | null;
  short_id: string | null;
  service_name: string | null;
  item_status: string | null;
  role: string;
  worker_id: string;
  worker_name: string | null;
  worker_role: string | null;
  returned_at: Date;
  returned_by_role: string | null;
  returned_by_name: string | null;
  reason: string | null;
  category: string | null;
  penalty: string | null;
  penalty_cancelled_at: Date | null;
  pay_back: string | null;
  window_ordinal: number | null;
}

/**
 * «Qayta yuvish» sahifasi uchun oylik ko'rinish (`GET /payroll/rewash`).
 * Faqat O'QIYDI — jarima yozish `RewashPenaltyService` da qoladi.
 */
@Injectable()
export class RewashOverviewService {
  constructor(
    private readonly tenantService: TenantService,
    @InjectRepository(OrderItemWorkLog)
    private readonly workLogRepo: Repository<OrderItemWorkLog>,
    private readonly rules: RewashRuleService,
  ) {}

  async overview(monthParam?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const month = monthParam?.trim() || businessDateKey(new Date()).slice(0, 7);
    const match = /^(\d{4})-(\d{2})$/.exec(month);
    const m = match ? Number(match[2]) : 0;
    if (!match || m < 1 || m > 12) {
      throw new BadRequestException("Oy YYYY-MM ko'rinishida bo'lsin");
    }
    const y = Number(match[1]);
    // Oyning o'rtasidan biznes oyi chegarasini olamiz — mintaqa siljishi
    // chegarani qo'shni oyga o'tkazib yubormasin.
    const from = businessMonthStartUtc(new Date(Date.UTC(y, m - 1, 15)));
    const to = businessMonthStartUtc(new Date(Date.UTC(y, m, 15)));

    const raw = await this.workLogRepo
      .createQueryBuilder('w')
      .innerJoin('w.worker', 'worker')
      .leftJoin('w.orderItem', 'item')
      .leftJoin('item.service', 'service')
      .leftJoin('item.order', 'ord')
      .leftJoin('w.returnedBy', 'rb')
      // Bekor qilingan jarima ham olinadi — qatorda «bekor qilingan» deb
      // turishi uchun; summaga esa faqat bekor qilinmagani kiradi.
      .leftJoin('w.penaltyAdjustment', 'pen')
      .leftJoin(
        'w.payReversalAdjustment',
        'back',
        'back.cancelled_at IS NULL',
      )
      .select([
        'w.id AS log_id',
        'w.order_item_id AS order_item_id',
        'w.order_id AS order_id',
        'ord.order_number AS order_number',
        'item.short_id AS short_id',
        'service.name AS service_name',
        'item.item_status AS item_status',
        'w.role AS role',
        'w.worker_id AS worker_id',
        'worker.full_name AS worker_name',
        'worker.role AS worker_role',
        'w.returned_at AS returned_at',
        'w.returned_by_role AS returned_by_role',
        'rb.full_name AS returned_by_name',
        'w.rewash_reason AS reason',
        'w.rewash_category AS category',
        'pen.amount AS penalty',
        'pen.cancelled_at AS penalty_cancelled_at',
        'back.amount AS pay_back',
        'w.rewash_window_ordinal AS window_ordinal',
      ])
      .where('w.company_id = :companyId', { companyId })
      .andWhere('w.status = :status', { status: WorkLogStatus.RETURNED })
      .andWhere('w.returned_at >= :from AND w.returned_at < :to', { from, to })
      .getRawMany<RawRow>();

    const rows: RewashLogRow[] = raw.map((r) => ({
      logId: r.log_id,
      orderItemId: r.order_item_id,
      orderId: r.order_id,
      orderNumber: r.order_number != null ? Number(r.order_number) : null,
      shortId: r.short_id,
      serviceName: r.service_name,
      itemStatus: r.item_status,
      role: r.role,
      workerId: r.worker_id,
      workerName: r.worker_name ?? '',
      workerRole: r.worker_role ?? '',
      returnedAt: new Date(r.returned_at),
      returnedByRole: r.returned_by_role,
      returnedByName: r.returned_by_name,
      reason: r.reason?.trim() || null,
      category: r.category,
      penalty: r.penalty_cancelled_at ? 0 : Number(r.penalty) || 0,
      penaltyCancelled: !!r.penalty_cancelled_at && Number(r.penalty) > 0,
      payBack: Number(r.pay_back) || 0,
      windowOrdinal: r.window_ordinal != null ? Number(r.window_ordinal) : null,
    }));

    const handled = await this.handledInMonth(companyId, from, to);

    // Qoida — VERSIYALARDAN: har qaytarish o'z paytidagi qoida bilan,
    // limit esa oyning amaldagi (oxirgi) qoidasi bilan.
    const versions = await this.rules.versions(companyId);
    const now = new Date();
    // Limit holati — oy oxiriga (joriy oyda — hozirga) qadar.
    const asOf = now < to ? now : new Date(to.getTime() - 1);
    const monthRule = ruleAtFrom(versions, asOf);
    const pending = now < to ? (versions.find((v) => v.effectiveFrom > now) ?? null) : null;

    const windowUsed = await this.windowUsed(
      companyId,
      monthRule,
      [...new Set(rows.map((r) => r.workerId))],
      asOf,
    );
    const overview = buildRewashOverview(month, monthRule, rows, handled, {
      ruleAt: (at) => ruleAtFrom(versions, at),
      windowUsed,
    });
    return {
      ...overview,
      // Qoida oy ichida kuchga kirgan bo'lsa — o'sha payt (oy o'rtasida
      // yoqilgan/o'chirilgan); oy boshidan amal qilsa — null.
      ruleFrom: monthRule.effectiveFrom > from ? monthRule.effectiveFrom.toISOString() : null,
      pending: pending
        ? { ...pending, effectiveFrom: pending.effectiveFrom.toISOString() }
        : null,
    };
  }

  /**
   * Xodimning O'Z ko'rinishi (`GET /payroll/rewash/me`) — joriy oy holati
   * (qaytishlar, ushlangan, limit), amaldagi qoida, kutilayotgan o'zgarish
   * va o'z qaytishlari (faqat o'zining ushlanmasi bilan). Xodim boshqalar
   * qancha yo'qotganini ko'rmaydi.
   */
  async mine(workerId: string, monthParam?: string) {
    const all = await this.overview(monthParam);
    const row = all.workers.find((w) => w.workerId === workerId) ?? null;
    // Shu oyda qaytishi bo'lmagan xodimning oynasida ham o'tgan oylardagi
    // qaytish turgan bo'lishi mumkin — limit undan hisoblanadi.
    const limit =
      row?.limit ??
      rewashLimitFor(
        all.rule,
        (
          await this.windowUsed(
            this.tenantService.requireCompanyId(),
            all.rule as ResolvedRewashRule,
            [workerId],
            new Date(),
          )
        ).get(workerId) ?? 0,
      );
    const events = all.events
      .filter((e) => e.charges.some((c) => c.workerId === workerId))
      .map((e) => ({ ...e, charges: e.charges.filter((c) => c.workerId === workerId) }));
    return {
      month: all.month,
      rule: all.rule,
      pending: all.pending,
      me: {
        returns: row?.returns ?? 0,
        handled: row?.handled ?? null,
        rate: row?.rate ?? null,
        penalty: row?.penalty ?? 0,
        payBack: row?.payBack ?? 0,
        total: row?.total ?? 0,
        // Qaytish bo'lmasa ham limit ko'rinsin («Bepul 0/2»).
        limit,
      },
      events: events.slice(0, 10),
    };
  }

  /** Xodimlar oynasidagi hozirgi qaytishlar — faqat «Limit + jarima» da. */
  private async windowUsed(
    companyId: string,
    rule: ResolvedRewashRule,
    workerIds: string[],
    asOf: Date,
  ): Promise<Map<string, number>> {
    if (!rule.enabled || rule.mode !== RewashPenaltyMode.FREE_QUOTA) return new Map();
    return windowReturnCounts(this.workLogRepo.manager, {
      companyId,
      workerIds,
      windowSize: rule.windowSize,
      countFrom: rewashCountFrom(rule),
      asOf,
    });
  }

  /**
   * Shu oyda bajarilgan ishlar — qaytish ulushining maxraji. ISH (yozuv)
   * bo'yicha sanaladi, buyum bo'yicha emas: qayta yuvilgan gilam qaytadan
   * ishlanadi va qaytsa — ikkinchi qaytarish. Buyum bo'yicha sanalsa
   * ulush 100% dan oshardi. Shu oy qaytgan ish ham kiradi (o'tgan oy
   * tugatilgan bo'lsa ham) — har qaytarish maxrajda bor.
   */
  private async handledInMonth(companyId: string, from: Date, to: Date) {
    const base = this.workLogRepo
      .createQueryBuilder('w')
      .where('w.company_id = :companyId', { companyId })
      .andWhere('w.status IN (:...statuses)', {
        statuses: [WorkLogStatus.COUNTED, WorkLogStatus.RETURNED],
      })
      .andWhere('w.role IN (:...roles)', { roles: REWASH_ROLES })
      // Shu oy tugatilgan ish YOKI shu oy qaytgan ish: o'tgan oy yuvilib shu
      // oy qaytgan gilam ham maxrajda bo'lsin — aks holda ulush 100% dan
      // oshib ketardi (surat bo'sh «—» bo'lib qolardi).
      .andWhere(
        '((w.completed_at >= :from AND w.completed_at < :to) OR (w.status = :returned AND w.returned_at >= :from AND w.returned_at < :to))',
        { from, to, returned: WorkLogStatus.RETURNED },
      );
    const [perWorker, total] = await Promise.all([
      base
        .clone()
        .select('w.worker_id', 'worker_id')
        .addSelect('COUNT(*)', 'cnt')
        .groupBy('w.worker_id')
        .getRawMany<{ worker_id: string; cnt: string }>(),
      base
        .clone()
        .select('COUNT(*)', 'cnt')
        .getRawOne<{ cnt: string }>(),
    ]);
    return {
      total: Number(total?.cnt) || 0,
      byWorker: new Map(perWorker.map((r) => [r.worker_id, Number(r.cnt) || 0])),
    };
  }
}
