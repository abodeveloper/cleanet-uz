import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { businessDateKey } from '../../common/utils/business-time.util';
import { BusinessStatsService } from './analytics/business-stats.service';
import { BusinessForecastService } from './analytics/business-forecast.service';
import {
  type BusinessDay,
  type PeriodSummary,
  enumerateDays,
  shiftDay,
  summarizePeriod,
} from './analytics/business-stats-rules';
import { BusinessFindingsService } from './health/business-findings.service';
import { WorkshopBriefService } from './health/workshop-brief.service';
import { HealthRulesDto } from './dto/health-rules.dto';
import { HEALTH_AREAS_BY_ROLE } from './health/business-health-rules';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Bir so'rovda ko'rsatiladigan eng uzun davr. */
const MAX_RANGE_DAYS = 366;

/**
 * «Tahlil» sahifasi: topilmalar (hayot sikli bilan) va kunlik ko'rsatkichlar.
 * Rahbar va menejer; menejerda pul sohasi yo'q (`HEALTH_AREAS_BY_ROLE`) —
 * tushum va chiqim unga BERILMAYDI (frontendda yashirish himoya emas).
 */
@ApiTags('AI tahlil')
@ApiBearerAuth()
@Controller('ai/insights')
@Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
export class AiInsightsController {
  constructor(
    private readonly findings: BusinessFindingsService,
    private readonly stats: BusinessStatsService,
    private readonly forecasts: BusinessForecastService,
    private readonly workshopBrief: WorkshopBriefService,
  ) {}

  /** Keyingi 7 / 30 kun: buyurtmalar va (faqat rahbarga) tushum. */
  @Get('forecast')
  @ApiOperation({ summary: 'Buyurtma va tushum prognozi (oraliq bilan)' })
  forecast(@CurrentUser() user: AuthUser) {
    if (!user.companyId) throw new BadRequestException('Korxona aniqlanmadi');
    const money = (HEALTH_AREAS_BY_ROLE[user.role] ?? []).includes('money');
    return this.forecasts.forecast(
      user.companyId,
      money ? ['ordersCreated', 'revenue'] : ['ordersCreated'],
    );
  }

  @Get('findings')
  @ApiOperation({
    summary: 'Biznes tahlili topilmalari (ochiq yoki hal bo‘lgan)',
  })
  listFindings(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
  ) {
    return this.findings.list(
      user,
      status === 'resolved' ? 'resolved' : 'open',
    );
  }

  /**
   * Sex bo'limining «AI xulosasi». Bo'lim sahifasini ko'radigan operatorga ham
   * ochiq, lekin davomat va ruxsat tavsiyasi unga berilmaydi.
   */
  @Get('workshop')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({
    summary: 'Yuvish bo‘limi xulosasi: qayerda va nega kutilyapti',
  })
  workshop(
    @CurrentUser() user: AuthUser,
    @Query('washLine') washLine?: string,
    @Query('locale') locale?: string,
  ) {
    return this.workshopBrief.brief(
      user,
      washLine || 'all',
      locale || 'uz-latn',
    );
  }

  @Get('rules')
  @ApiOperation({ summary: 'Tahlil chegaralari (foizlar)' })
  rules(@CurrentUser() user: AuthUser) {
    return this.findings.rules(user);
  }

  /** Chegarani faqat RAHBAR o'zgartiradi — u biznes qarori. */
  @Put('rules')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Tahlil chegaralarini saqlash (rahbar)' })
  saveRules(@CurrentUser() user: AuthUser, @Body() dto: HealthRulesDto) {
    return this.findings.saveRules(user, dto);
  }

  @Patch('findings/:id/ack')
  @ApiOperation({ summary: 'Topilmani «Ko‘rdim» deb belgilash' })
  acknowledge(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.findings.acknowledge(user, id);
  }

  /**
   * Davr ko'rsatkichlari va undan OLDINGI teng davr bilan solishtirish.
   * Standart — oxirgi 30 kun (bugun bilan).
   */
  @Get('kpi')
  @ApiOperation({ summary: 'Kunlik ko‘rsatkichlar va davr xulosasi' })
  async kpi(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    if (!user.companyId) throw new BadRequestException('Korxona aniqlanmadi');
    const today = businessDateKey(new Date());
    const end = to && DAY_RE.test(to) ? to : today;
    const start = from && DAY_RE.test(from) ? from : shiftDay(end, -29);
    const length = enumerateDays(start, end).length;
    if (start > end || length === 0 || length > MAX_RANGE_DAYS) {
      throw new BadRequestException('Davr noto‘g‘ri');
    }
    const prevEnd = shiftDay(start, -1);
    const prevStart = shiftDay(prevEnd, -(length - 1));

    const [days, prevDays] = await Promise.all([
      this.stats.range(user.companyId, start, end),
      this.stats.range(user.companyId, prevStart, prevEnd),
    ]);
    const money = (HEALTH_AREAS_BY_ROLE[user.role] ?? []).includes('money');
    return {
      from: start,
      to: end,
      days: days.map((d) => (money ? d : hideMoneyDay(d))),
      summary: money ? summarizePeriod(days) : hideMoney(summarizePeriod(days)),
      previous: {
        from: prevStart,
        to: prevEnd,
        // Grafikdagi punktir chiziq — o'tgan davr kunma-kun.
        days: prevDays.map((d) => (money ? d : hideMoneyDay(d))),
        summary: money
          ? summarizePeriod(prevDays)
          : hideMoney(summarizePeriod(prevDays)),
      },
    };
  }
}

/** «0» emas, `null`: menejer ekranida «tushum 0» yolg'on raqam bo'lardi. */
type MoneyHidden<T> = Omit<T, 'revenue' | 'expenses'> & {
  revenue: number | null;
  expenses: number | null;
};

function hideMoney(s: PeriodSummary): MoneyHidden<PeriodSummary> {
  return { ...s, revenue: null, expenses: null };
}

function hideMoneyDay(d: BusinessDay): MoneyHidden<BusinessDay> {
  return { ...d, revenue: null, expenses: null };
}
