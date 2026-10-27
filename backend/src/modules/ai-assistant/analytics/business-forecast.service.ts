import { Injectable } from '@nestjs/common';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { BusinessStatsService } from './business-stats.service';
import { shiftDay } from './business-stats-rules';
import { FORECAST_MIN_DAYS, forecast } from './forecast-rules';

/** Model shuncha tarixdan o'rganadi (16 hafta — mavsum va trend uchun yetarli). */
const HISTORY_DAYS = 112;

export type ForecastMetric = 'ordersCreated' | 'revenue';

type Range = { value: number; low: number; high: number };

export type MetricForecast = {
  metric: ForecastMetric;
  /** Keyingi 7 / 30 kun (bugundan boshlab). */
  week: Range;
  month: Range;
  /** Taqqoslash uchun: oxirgi 7 / 30 tugagan kun haqiqati. */
  lastWeek: number;
  lastMonth: number;
  /** Bugundan boshlab har kun (grafikdagi davom va soya), 30 ta. */
  daily: Range[];
};

export type BusinessForecast = {
  /** Tugagan kunlar soni (bugunsiz) — prognoz shundan o'rganadi. */
  historyDays: number;
  minDays: number;
  metrics: MetricForecast[];
};

/**
 * Keyingi 7 va 30 kun prognozi — kunlik ko'rsatkichlardan
 * (`business_day_stats`). Bugun hali tugamagan, shuning uchun tarix
 * kecha bilan tugaydi va prognoz bugundan boshlanadi.
 */
@Injectable()
export class BusinessForecastService {
  constructor(private readonly stats: BusinessStatsService) {}

  async forecast(
    companyId: string,
    metrics: ForecastMetric[],
  ): Promise<BusinessForecast> {
    const yesterday = shiftDay(businessDateKey(new Date()), -1);
    const days = await this.stats.range(
      companyId,
      shiftDay(yesterday, -(HISTORY_DAYS - 1)),
      yesterday,
    );
    // Korxona yaqinda ochilgan bo'lsa boshidagi bo'sh kunlar tarix emas.
    const firstActive = days.findIndex(
      (d) => d.ordersCreated > 0 || d.revenue > 0,
    );
    const history = firstActive < 0 ? [] : days.slice(firstActive);

    const out: MetricForecast[] = [];
    for (const metric of metrics) {
      const series = history.map((d) => Number(d[metric]) || 0);
      const f = forecast(series, 30);
      if (!f) continue;
      const sum = (n: number) =>
        Math.round(series.slice(-n).reduce((s, v) => s + v, 0));
      out.push({
        metric,
        week: f.total(7),
        month: f.total(30),
        lastWeek: sum(7),
        lastMonth: sum(30),
        daily: f.daily.map((_, i) => f.day(i)),
      });
    }
    return {
      historyDays: history.length,
      minDays: FORECAST_MIN_DAYS,
      metrics: out,
    };
  }
}
