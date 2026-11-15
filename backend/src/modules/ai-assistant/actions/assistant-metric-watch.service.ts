import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { NotificationCategory, UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import {
  isWorkingDate,
  workCalendarOf,
} from '../../../common/settings/work-calendar';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { AssistantMetricWatch } from '../../../entities/assistant-metric-watch.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import type { RoutedNotification } from '../../notifications/notification.types';
import { BusinessStatsService } from '../analytics/business-stats.service';
import type { BusinessDay } from '../analytics/business-stats-rules';
import { HEALTH_AREAS_BY_ROLE } from '../health/business-health-rules';
import {
  METRIC_DEFAULT_CHECK_MINUTE,
  METRIC_FIELD,
  METRIC_LABEL_UZ,
  METRIC_WATCH_MAX_DAYS,
  MONEY_METRICS,
  type MetricDirection,
  type MetricKey,
  firstWatchDay,
  judgeMetric,
  minuteText,
  shiftDate,
  tashkentMinute,
} from './metric-watch-rules';

type OpenRow = {
  id: string;
  company_id: string;
  user_id: string;
  metric: MetricKey;
  direction: MetricDirection;
  threshold: string;
  check_minute: number | null;
  daily: boolean;
  role: UserRole;
  is_active: boolean;
  attendance_rules: unknown;
};

/** Pul ko'rsatkichi — faqat pul sohasini ko'radigan rol (`seesMoney` bilan bir qoida). */
export function roleSeesMetric(role: UserRole, metric: MetricKey): boolean {
  if (!MONEY_METRICS.has(metric)) return true;
  return (HEALTH_AREAS_BY_ROLE[role] ?? []).includes('money');
}

/**
 * Ko'rsatkich kuzatuvlari: yaratish (AI amali tasdiqlanganda), to'xtatish
 * (chatdan) va har 5 daqiqada tekshirish. Raqam «Tahlil» bilan BIR manbadan
 * (`BusinessStatsService.range`, bugun jonli), korxona bo'yicha bir marta.
 * Xabar FAQAT so'raganga.
 */
@Injectable()
export class AssistantMetricWatchService {
  private readonly logger = new Logger(AssistantMetricWatchService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(AssistantMetricWatch)
    private readonly repo: Repository<AssistantMetricWatch>,
    private readonly stats: BusinessStatsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Bugungi qiymat — taklif kartasida «Hozir: …». Xato bo'lsa `null`. */
  async currentValue(
    companyId: string,
    metric: MetricKey,
  ): Promise<number | null> {
    try {
      const today = businessDateKey(new Date());
      const [day] = await this.stats.range(companyId, today, today);
      return day ? Number(day[METRIC_FIELD[metric]]) || 0 : 0;
    } catch {
      return null;
    }
  }

  async create(
    input: {
      metric: MetricKey;
      direction: MetricDirection;
      threshold: number;
      checkMinute: number | null;
      daily: boolean;
    },
    user: AuthUser,
    now = new Date(),
  ): Promise<{
    id: string;
    startsOn: string;
    endsOn: string;
    checkMinute: number | null;
  }> {
    const today = businessDateKey(now);
    // «Kam bo'lsa» doim bitta soatda; «oshsa» — kun davomida.
    const checkMinute =
      input.direction === 'below'
        ? (input.checkMinute ?? METRIC_DEFAULT_CHECK_MINUTE)
        : null;
    const startsOn = firstWatchDay(
      today,
      input.direction,
      checkMinute,
      tashkentMinute(now),
    );
    const endsOn = input.daily
      ? shiftDate(startsOn, METRIC_WATCH_MAX_DAYS - 1)
      : startsOn;
    // Bitta odamda bitta ko'rsatkichga bitta ochiq kuzatuv.
    await this.repo.update(
      { userId: user.userId, metric: input.metric, stoppedAt: IsNull() },
      { stoppedAt: now, stopReason: 'replaced' },
    );
    const row = await this.repo.save(
      this.repo.create({
        companyId: user.companyId!,
        userId: user.userId,
        metric: input.metric,
        direction: input.direction,
        threshold: String(input.threshold),
        checkMinute,
        daily: input.daily,
        startsOn,
        endsOn,
        lastDay: null,
        lastValue: null,
        firedCount: 0,
        stoppedAt: null,
        stopReason: null,
      }),
    );
    return { id: row.id, startsOn, endsOn, checkMinute };
  }

  /** Xodimning ochiq kuzatuvlari (ro'yxat va to'xtatish kartasi uchun). */
  async listOpen(user: AuthUser): Promise<
    Array<{
      id: string;
      metric: MetricKey;
      direction: MetricDirection;
      threshold: number;
      checkMinute: number | null;
      daily: boolean;
      startsOn: string;
      endsOn: string;
    }>
  > {
    const rows = await this.repo.find({
      where: {
        userId: user.userId,
        companyId: user.companyId!,
        stoppedAt: IsNull(),
      },
      order: { createdAt: 'ASC' },
      take: 20,
    });
    return rows.map((r) => ({
      id: r.id,
      metric: r.metric as MetricKey,
      direction: r.direction as MetricDirection,
      threshold: Number(r.threshold),
      checkMinute: r.checkMinute,
      daily: r.daily,
      startsOn: String(r.startsOn).slice(0, 10),
      endsOn: String(r.endsOn).slice(0, 10),
    }));
  }

  /** To'xtatish — faqat o'z kuzatuvlari. Nechtasi to'xtagani qaytadi. */
  async stop(ids: string[], user: AuthUser): Promise<number> {
    if (ids.length === 0) return 0;
    const res = await this.repo
      .createQueryBuilder()
      .update()
      .set({ stoppedAt: () => 'now()', stopReason: 'stopped' })
      .where(
        'id IN (:...ids) AND user_id = :userId AND company_id = :cid AND stopped_at IS NULL',
        {
          ids,
          userId: user.userId,
          cid: user.companyId,
        },
      )
      .execute();
    return res.affected ?? 0;
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async tick(): Promise<void> {
    try {
      await this.checkDue();
    } catch (err) {
      this.logger.error(
        'Ko‘rsatkich kuzatuvlarini tekshirib bo‘lmadi',
        err as Error,
      );
    }
  }

  async checkDue(now = new Date()): Promise<void> {
    const today = businessDateKey(now);
    const nowMinute = tashkentMinute(now);
    const expiredRaw: unknown = await this.db.query(
      `UPDATE assistant_metric_watches
          SET stopped_at = now(), stop_reason = 'expired'
        WHERE stopped_at IS NULL AND ends_on < $1
      RETURNING id, company_id, user_id, metric, daily`,
      [today],
    );
    // «Har kuni» kuzatuv muddati tugaganini AYTAMIZ: ilgari jim to'xtardi
    // va xodim xabar nega kelmay qolganini bilmasdi. Bir martalik — jim.
    const expired = (
      Array.isArray(expiredRaw) && Array.isArray(expiredRaw[0])
        ? expiredRaw[0]
        : expiredRaw
    ) as Array<{
      id: string;
      company_id: string;
      user_id: string;
      metric: MetricKey;
      daily: boolean;
    }>;
    for (const e of expired ?? []) {
      if (e.daily) await this.notifyEnded(e);
    }
    const rows: OpenRow[] = await this.db.query(
      `SELECT w.id, w.company_id, w.user_id, w.metric, w.direction, w.threshold,
              w.check_minute, w.daily, u.role::text AS role, u.is_active,
              c.attendance_rules
         FROM assistant_metric_watches w
         JOIN users u ON u.id = w.user_id
         JOIN companies c ON c.id = w.company_id
        WHERE w.stopped_at IS NULL
          AND w.starts_on <= $1
          AND w.last_day IS DISTINCT FROM $1
          AND (w.check_minute IS NULL OR w.check_minute <= $2)
        ORDER BY w.company_id
        LIMIT 500`,
      [today, nowMinute],
    );
    const byCompany = new Map<string, OpenRow[]>();
    for (const r of rows) {
      byCompany.set(r.company_id, [...(byCompany.get(r.company_id) ?? []), r]);
    }
    for (const [companyId, list] of byCompany) {
      // Dam olish / bayram kuni hukm yo'q: «kam bo'lsa» har dam olish kuni yolg'on xabar berardi.
      if (!isWorkingDate(workCalendarOf(list[0].attendance_rules), today)) {
        for (const w of list) await this.claim(w, today, null, false);
        continue;
      }
      let day: BusinessDay | undefined;
      try {
        [day] = await this.stats.range(companyId, today, today);
      } catch (err) {
        // Kun belgilanmaydi — keyingi tikda qayta.
        this.logger.warn(
          `Ko‘rsatkichlar olinmadi (${companyId}): ${String(err)}`,
        );
        continue;
      }
      for (const w of list) {
        if (!w.is_active || !roleSeesMetric(w.role, w.metric)) {
          await this.repo.update(
            { id: w.id, stoppedAt: IsNull() },
            { stoppedAt: now, stopReason: 'no_access' },
          );
          continue;
        }
        const value = day ? Number(day[METRIC_FIELD[w.metric]]) || 0 : 0;
        const verdict = judgeMetric(
          {
            direction: w.direction,
            threshold: Number(w.threshold),
            checkMinute: w.check_minute,
          },
          value,
          nowMinute,
        );
        if (verdict === 'wait') continue;
        const fire = verdict === 'fire';
        if (await this.claim(w, today, value, fire)) {
          if (fire) await this.notify(w, value, nowMinute);
        }
      }
    }
  }

  /**
   * Kunni ATOMAR belgilaydi (`last_day IS DISTINCT FROM`): ikki jarayon
   * bitta kunni ikki marta hukm qilmaydi. Bir martalik kuzatuv shu bilan
   * yopiladi.
   */
  private async claim(
    w: OpenRow,
    today: string,
    value: number | null,
    fire: boolean,
  ): Promise<boolean> {
    const raw: unknown = await this.db.query(
      `UPDATE assistant_metric_watches
          SET last_day = $2,
              last_value = $3,
              fired_count = fired_count + $4,
              stopped_at = CASE WHEN daily THEN NULL ELSE now() END,
              stop_reason = CASE WHEN daily THEN NULL ELSE 'done' END
        WHERE id = $1 AND stopped_at IS NULL AND last_day IS DISTINCT FROM $2
      RETURNING id`,
      [w.id, today, value, fire ? 1 : 0],
    );
    // Postgres'da `UPDATE … RETURNING` → `[qatorlar, soni]`.
    const rows = Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw;
    return Array.isArray(rows) && rows.length > 0;
  }

  private async notifyEnded(e: {
    id: string;
    company_id: string;
    user_id: string;
    metric: MetricKey;
  }): Promise<void> {
    const routed: RoutedNotification = {
      recipientId: e.user_id,
      category: NotificationCategory.SYSTEM,
      type: 'assistant_metric_watch',
      title: `${METRIC_LABEL_UZ[e.metric]} kuzatuvi tugadi (${METRIC_WATCH_MAX_DAYS} kun)`,
      body: 'Davom ettirish uchun AI yordamchidan qayta so‘rang',
      data: {
        msg: 'assistant_metric_ended',
        metric: e.metric,
        days: METRIC_WATCH_MAX_DAYS,
      },
    };
    try {
      await this.notifications.deliver(e.company_id, [routed], [], null);
    } catch (err) {
      this.logger.error(
        `Kuzatuv tugashi xabari yuborilmadi (${e.id})`,
        err as Error,
      );
    }
  }

  private async notify(
    w: OpenRow,
    value: number,
    nowMinute: number,
  ): Promise<void> {
    const money = MONEY_METRICS.has(w.metric);
    const threshold = Number(w.threshold);
    const at = minuteText(
      w.direction === 'below'
        ? (w.check_minute ?? METRIC_DEFAULT_CHECK_MINUTE)
        : nowMinute,
    );
    const unit = money ? 'so‘m' : 'ta';
    const fmt = (n: number) =>
      `${Math.round(n).toLocaleString('ru-RU').replace(/\s/g, ' ')} ${unit}`;
    const label = METRIC_LABEL_UZ[w.metric];
    const msg = `assistant_metric_${w.direction}_${money ? 'money' : 'count'}`;
    const routed: RoutedNotification = {
      recipientId: w.user_id,
      category: NotificationCategory.SYSTEM,
      type: 'assistant_metric_watch',
      // «1 000 so‘mdan», «20 tadan» — qo'shimcha birlikka qo'shilib yoziladi.
      title:
        w.direction === 'below'
          ? `${label}: ${fmt(value)} — ${fmt(threshold)}dan kam`
          : `${label}: ${fmt(value)} — ${fmt(threshold)}dan oshdi`,
      body: `Bugun ${at} holatiga · Siz so‘ragan kuzatuv`,
      data: {
        msg,
        metric: w.metric,
        value: Math.round(value),
        threshold: Math.round(threshold),
        at,
        url: '/insights',
        // «Har kuni» — xabarning o'zida «To'xtatish» tugmasi (bildirishnoma ro'yxati).
        ...(w.daily ? { alertKind: 'metric_watch', alertId: w.id } : {}),
      },
    };
    try {
      await this.notifications.deliver(w.company_id, [routed], [], null);
    } catch (err) {
      // Kun belgilangan — xabar xatosi takror yuborishga olib kelmasin.
      this.logger.error(`Kuzatuv xabari yuborilmadi (${w.id})`, err as Error);
    }
  }
}
