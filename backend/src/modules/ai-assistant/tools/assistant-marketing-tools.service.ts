import { Injectable } from '@nestjs/common';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../../common/permissions/action-permissions';
import { CompanyPermissionsService } from '../../../common/services/company-permissions.service';
import { formatSom } from '../../../common/utils/money.util';
import { BonusService } from '../../bonus/bonus.service';
import { QualityComplaintsService } from '../../follow-ups/quality-complaints.service';
import {
  PromotionsAdminService,
  type PromotionReportPeriod,
} from '../../promotions/promotions-admin.service';
import type { PromotionStatus } from '../../promotions/promotion-rules';
import { SmsBalanceService } from '../../sms-balance/sms-balance.service';
import { CustomerSmsService } from '../../sms/customer-sms.service';
import type {
  AssistantDataToolName,
  AssistantNavLink,
  AssistantToolCall,
} from './assistant-tool.types';
import { orderNavLink } from './assistant-nav-links';
import { resolveToolRange } from './assistant-period';

/** Mijozlar bilan ishlash bo'limi tool'lari (SMS, aksiya va bonus, shikoyat). */
export const MARKETING_TOOL_NAMES = [
  'sms_account',
  'promotions_report',
  'complaints_open',
] as const satisfies readonly AssistantDataToolName[];
export type MarketingToolName = (typeof MARKETING_TOOL_NAMES)[number];

export function isMarketingTool(name: string): name is MarketingToolName {
  return (MARKETING_TOOL_NAMES as readonly string[]).includes(name);
}

type ToolPayload = { summary: string; links?: AssistantNavLink[] };

const STATUS_UZ: Record<PromotionStatus, string> = {
  active: 'faol',
  paused: 'to‘xtatilgan',
  scheduled: 'hali boshlanmagan',
  ended: 'tugagan',
  limit_reached: 'limit tugagan',
};
const PERIOD_UZ: Record<PromotionReportPeriod, string> = {
  thisMonth: 'shu oy',
  lastMonth: 'o‘tgan oy',
  last90: 'oxirgi 90 kun',
  all: 'butun davr',
};
/** Ekrandagi nomlar bilan bir xil (`ratingReasons`). */
const REASON_UZ: Record<string, string> = {
  late: 'kech olib kelishdi',
  stain: 'dog‘ yoki hid ketmagan',
  damaged: 'buyum shikastlangan',
  service: 'muomala yoqmadi',
  price: 'narx qimmat',
  other: 'boshqa',
};
/** «Shikoyatlar» sahifasidagi «24 soatdan oshdi» chegarasi bilan bir xil. */
const STALE_HOURS = 24;
const MAX_ROWS = 8;

const clean = (v: unknown, max = 40): string =>
  (typeof v === 'string' ? v : '')
    .replace(/[\p{Cc}`*_#>|\\]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/**
 * AI ilgari bu bo'limlarni umuman ko'rmasdi: «SMS balansim qancha?» ga
 * «ma'lumot yo'q» derdi (2026-12-22). Raqamlar sahifalarning O'Z
 * servislaridan — ekrandagi bilan bir xil. Sozlanadigan huquq shu yerda ham
 * tekshiriladi: rol ro'yxati faqat huquq BERILISHI mumkin bo'lganlar.
 */
@Injectable()
export class AssistantMarketingToolsService {
  constructor(
    private readonly smsBalance: SmsBalanceService,
    private readonly customerSms: CustomerSmsService,
    private readonly promotions: PromotionsAdminService,
    private readonly bonus: BonusService,
    private readonly complaints: QualityComplaintsService,
    private readonly permissions: CompanyPermissionsService,
  ) {}

  run(user: AuthUser, call: AssistantToolCall): Promise<ToolPayload> {
    switch (call.name as MarketingToolName) {
      case 'sms_account':
        return this.smsAccount(user);
      case 'promotions_report':
        return this.promotionsReport(user, call);
      case 'complaints_open':
        return this.complaintsOpen(call);
    }
  }

  private async smsAccount(user: AuthUser): Promise<ToolPayload> {
    const companyId = user.companyId;
    if (!companyId) throw new Error('Korxona konteksti yo‘q');
    const [money, sms] = await Promise.all([
      this.smsBalance.overview(companyId),
      this.customerSms.overview(companyId),
    ]);
    const free =
      sms.billing === 'at_cost'
        ? 'Tarifda tekin SMS yo‘q — hamma SMS balansdan.'
        : sms.limit > 0
          ? `Tarifdagi tekin SMS (faqat buyurtma xabarlari): shu oy ${sms.used} ta ishlatildi, ${Math.max(0, sms.limit - sms.used)} ta qoldi (oyiga ${sms.limit}).`
          : 'Tarifdagi tekin SMS soni cheklanmagan (faqat buyurtma xabarlari).';
    return {
      summary: [
        `SMS hisobi: balans ${formatSom(money.balance)}.`,
        `- ${free}`,
        `- Mijozlarga buyurtma SMS’lari ${sms.enabled ? 'yoqilgan' : 'o‘chirilgan'}. Shu oy ketmagan: ${sms.notSent} ta${sms.noBalance ? `, shundan ${sms.noBalance} tasi balans yetmagani uchun` : ''}.`,
        `- Bitta SMS taxminiy narxi: buyurtma xabari ${formatSom(money.serviceSmsPrice)}, reklama ${formatSom(money.promoSmsPrice)}.`,
        `- Reklama SMS’iga rozi mijozlar: ${sms.promoConsents} ta.`,
        `- To‘ldirish: «SMS → Hisob» sahifasida${money.topupAvailable ? '' : ' (hozir onlayn to‘ldirish yopiq)'}.`,
      ].join('\n'),
    };
  }

  private async promotionsReport(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const allowed = await this.permissions.can(
      user.companyId!,
      user.userId,
      user.role,
      COMPANY_ACTIONS.PROMOTIONS_MANAGE,
    );
    if (!allowed) {
      return {
        summary:
          'Bu xodimda aksiyalarni ko‘rish huquqi yo‘q — rahbar «Sozlamalar → Ish qoidalari» da beradi. Raqam aytilmaydi.',
      };
    }
    const period = reportPeriod(call.params?.period);
    // Tushum — sahifadagi kabi faqat rahbar va menejerga.
    const seesRevenue =
      user.role === UserRole.COMPANY_ADMIN || user.role === UserRole.MANAGER;
    const [list, report, program, bonus] = await Promise.all([
      this.promotions.list(),
      this.promotions.report(period, seesRevenue),
      this.bonus.currentProgram(),
      this.bonus.summary(),
    ]);
    const byId = new Map(report.rows.map((r) => [r.promotionId, r]));
    const t = report.totals;
    const rows = [...list]
      .sort(
        (a, b) =>
          (byId.get(b.id)?.orders ?? 0) - (byId.get(a.id)?.orders ?? 0) ||
          Number(b.status === 'active') - Number(a.status === 'active'),
      )
      .slice(0, MAX_ROWS)
      .map((p) => {
        const r = byId.get(p.id);
        const reward =
          p.rewardType === 'percent'
            ? `${Number(p.rewardValue)}%`
            : formatSom(Number(p.rewardValue));
        return `- «${clean(p.name)}»${p.code ? ` (kod ${clean(p.code, 32)})` : ''}, ${reward}, ${STATUS_UZ[p.status]}: ${r?.orders ?? 0} ta buyurtma, yangi mijoz ${r?.newCustomers ?? 0}, chegirma ${formatSom(r?.discount ?? 0)}${r?.revenue != null ? `, tushum ${formatSom(r.revenue)}` : ''}`;
      });
    return {
      summary: [
        `Aksiyalar natijasi (${PERIOD_UZ[period]}): ${t.orders} ta buyurtma, yangi mijoz ${t.newCustomers}, berilgan chegirma ${formatSom(t.discount)}${t.revenue != null ? `, yopilgan buyurtmalardan tushum ${formatSom(t.revenue)}` : ''}.`,
        `Aksiyalar: jami ${list.length}, faol ${list.filter((p) => p.status === 'active').length}.`,
        ...rows,
        program.enabled
          ? `Bonus dasturi yoqilgan (keshbek ${program.cashbackPercent}%, buyurtmaning ko‘pi bilan ${program.maxPayPercent}% i). Mijozlarda turgan bonus: ${formatSom(bonus.outstanding)}, ${bonus.customers} ta mijozda; shu oy berilgan ${formatSom(bonus.grantedThisMonth)}.`
          : 'Bonus dasturi o‘chirilgan.',
      ].join('\n'),
    };
  }

  private async complaintsOpen(call: AssistantToolCall): Promise<ToolPayload> {
    const range = resolveToolRange(call.params, DateRangePeriod.LAST30);
    const [open, counts, stats] = await Promise.all([
      this.complaints.list('open'),
      this.complaints.counts(),
      this.complaints.stats(range.query),
    ]);
    const now = Date.now();
    const hours = (at: Date | string) =>
      Math.floor((now - new Date(at).getTime()) / 3_600_000);
    const stale = open.filter((c) => hours(c.createdAt) >= STALE_HOURS).length;
    const rows = open.slice(0, MAX_ROWS).map((c) => {
      const h = hours(c.createdAt);
      const age =
        h >= 48 ? `${Math.floor(h / 24)} kundan beri` : `${h} soatdan beri`;
      return `- ${c.order.orderNumber ? `№\u00a0${c.order.orderNumber}` : 'buyurtma'}, ${clean(c.customer?.fullName, 28) || 'mijoz noma’lum'}: ${REASON_UZ[c.reason ?? ''] ?? 'sabab aytilmagan'}, ${age}, mas’ul: ${clean(c.owner?.fullName, 28) || 'yo‘q'}`;
    });
    return {
      summary: [
        `Ochiq shikoyatlar: ${counts.open} ta${counts.open ? `, mas’ulsiz ${counts.unowned} ta, 24 soatdan oshgan ${stale} ta` : ''}.`,
        ...rows,
        `${range.label}: ${stats.total} ta shikoyat tushdi, ${stats.resolved} tasi hal bo‘ldi${stats.medianResolveHours != null ? `, odatda ${stats.medianResolveHours} soatda` : ''}.`,
        ...(stats.reasons.length
          ? [
              `Sabablar: ${stats.reasons
                .map(
                  (r) => `${REASON_UZ[r.reason] ?? 'aytilmagan'} — ${r.count}`,
                )
                .join(', ')}.`,
            ]
          : []),
      ].join('\n'),
      links: open
        .filter((c) => c.order.orderNumber != null)
        .slice(0, 5)
        .map((c) => orderNavLink(c.order.id, c.order.orderNumber!)),
    };
  }
}

/** Sahifada faqat to'rtta davr bor — boshqasi eng yaqiniga tushadi. */
export function reportPeriod(
  period: DateRangePeriod | undefined,
): PromotionReportPeriod {
  if (period === DateRangePeriod.LAST_MONTH) return 'lastMonth';
  if (!period || period === DateRangePeriod.THIS_MONTH) return 'thisMonth';
  return 'last90';
}
