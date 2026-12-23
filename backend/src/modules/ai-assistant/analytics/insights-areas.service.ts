import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import { cashDifference } from '../../../common/utils/cash-difference.query';
import { businessDateKey } from '../../../common/utils/business-time.util';
import {
  previousDateRange,
  resolveDateRange,
  type DateRange,
} from '../../../common/utils/date-range.util';
import { openDebt } from '../../../common/utils/open-debt.query';
import { visitPunctuality } from '../../../common/utils/visit-punctuality.query';
import { AttendanceService } from '../../attendance/attendance.service';
import { ReportsService } from '../../reports/reports.service';
import { attendanceFacts } from '../health/attendance-facts';
import { HEALTH_WINDOW_DAYS } from '../health/business-health-rules';
import { slowestOperator } from './insights-areas-rules';

/**
 * «Tahlil» sahifasidagi yo'nalishlar uchun `kpi` da yo'q raqamlar: murojaatlar,
 * yetkazish, xodimlar va pul. Har biri o'z sahifasi bilan BIR hisobdan —
 * murojaatlar «Natijalar» dan, foydadagi kamomad «Foyda va zarar» dan.
 */
@Injectable()
export class InsightsAreasService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly reports: ReportsService,
    private readonly attendance: AttendanceService,
  ) {}

  async areas(companyId: string, from: string, to: string, money: boolean) {
    const query = {
      period: DateRangePeriod.CUSTOM,
      dateFrom: from,
      dateTo: to,
    };
    const range = resolveDateRange(query)!;
    const prev = previousDateRange(range);
    const both = async <T>(load: (r: DateRange) => Promise<T>) => {
      const [cur, before] = await Promise.all([load(range), load(prev)]);
      return { cur, prev: before };
    };
    const [leads, delivery, staff, shortage, debt] = await Promise.all([
      this.reports.getLeadResults(query),
      both((r) => visitPunctuality(this.db, companyId, r)),
      both((r) => this.staff(companyId, r)),
      money ? both((r) => cashDifference(this.db, companyId, r)) : null,
      money ? openDebt(this.db, companyId, HEALTH_WINDOW_DAYS) : null,
    ]);
    return {
      leads: {
        cur: leads.summary,
        prev: leads.previous,
        slowest: slowestOperator(
          leads.operators,
          leads.summary.medianFirstContactMin,
        ),
      },
      delivery,
      staff,
      money: shortage && debt ? { shortage, debt: debt.total } : null,
    };
  }

  private async staff(companyId: string, range: DateRange) {
    const [facts, [row]] = await Promise.all([
      attendanceFacts(
        this.db,
        this.attendance,
        companyId,
        businessDateKey(range.from),
        businessDateKey(range.to),
      ),
      // Ishlagan xodim — davrda buyurtma amali yoki tsex ishi bor (rahbar xodim emas).
      this.db.query<{ n: string }[]>(
        `SELECT COUNT(DISTINCT u.id) AS n
           FROM (SELECT performed_by_id AS id FROM order_activity_logs
                  WHERE company_id = $1 AND created_at BETWEEN $2 AND $3
                 UNION
                 SELECT worker_id FROM order_item_work_logs
                  WHERE company_id = $1 AND completed_at BETWEEN $2 AND $3) w
           JOIN users u ON u.id = w.id
          WHERE u.role::text <> $4`,
        [companyId, range.from, range.to, UserRole.COMPANY_ADMIN],
      ),
    ]);
    const sum = (key: 'lateCount' | 'absentDays') =>
      facts.people.reduce((n, p) => n + p[key], 0);
    return {
      people: Number(row?.n ?? 0) || 0,
      attendance: facts.enabled
        ? { late: sum('lateCount'), absent: sum('absentDays') }
        : null,
    };
  }
}

export type InsightsAreas = Awaited<ReturnType<InsightsAreasService['areas']>>;
