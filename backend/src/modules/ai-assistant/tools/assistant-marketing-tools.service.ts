import { Injectable } from '@nestjs/common';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../../common/permissions/action-permissions';
import { CompanyPermissionsService } from '../../../common/services/company-permissions.service';
import { businessDateKey } from '../../../common/utils/business-time.util';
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
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import { Announcement } from '../../../entities/announcement.entity';
import type { PromoSmsCampaignStatus } from '../../../entities/promo-sms-campaign.entity';
import { businessDateLabel } from '../../../common/utils/business-time.util';
import { announcementStats } from '../../announcements/announcement-queries';
import {
  announcementPhase,
  type AnnouncementPhase,
} from '../../announcements/announcement-rules';
import { PromoSmsService } from '../../promo-sms/promo-sms.service';
import { stoppedPromoCheck } from '../../promotions/promo-code-state';
import { orderNavLink } from './assistant-nav-links';
import { resolveToolRange } from './assistant-period';

/** Mijozlar bilan ishlash bo'limi tool'lari (SMS, aksiya va bonus, shikoyat). */
export const MARKETING_TOOL_NAMES = [
  'sms_account',
  'promotions_report',
  'complaints_open',
  'sms_campaigns',
  'announcements_report',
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
const CAMPAIGN_UZ: Record<PromoSmsCampaignStatus, string> = {
  scheduled: 'rejada, hali jo‘natilmagan',
  sending: 'jo‘natilyapti',
  sent: 'jo‘natilgan',
  cancelled: 'bekor qilingan',
};
const PHASE_UZ: Record<AnnouncementPhase, string> = {
  draft: 'qoralama',
  scheduled: 'hali boshlanmagan',
  active: 'amalda',
  ended: 'tugagan',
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
    private readonly promoSms: PromoSmsService,
    @InjectDataSource() private readonly db: DataSource,
  ) {}

  run(user: AuthUser, call: AssistantToolCall): Promise<ToolPayload> {
    switch (call.name as MarketingToolName) {
      case 'sms_account':
        return this.smsAccount(user);
      case 'promotions_report':
        return this.promotionsReport(user, call);
      case 'complaints_open':
        return this.complaintsOpen(call);
      case 'sms_campaigns':
        return this.smsCampaigns(user);
      case 'announcements_report':
        return this.announcementsReport(user);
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

  /** «Reklama SMS» sahifasining o'z hisobi (`PromoSmsService.listCampaigns`). */
  private async smsCampaigns(user: AuthUser): Promise<ToolPayload> {
    const allowed = await this.permissions.can(
      user.companyId!,
      user.userId,
      user.role,
      COMPANY_ACTIONS.PROMO_SMS_SEND,
    );
    if (!allowed) {
      return {
        summary:
          'Bu xodimda reklama SMS bo‘limi huquqi yo‘q — rahbar «Sozlamalar → Ish qoidalari» da beradi. Raqam aytilmaydi.',
      };
    }
    const all = await this.promoSms.listCampaigns(user.companyId!);
    if (!all.length) {
      return { summary: 'Reklama SMS hali bir marta ham jo‘natilmagan.' };
    }
    const day = (d: Date | string | null) =>
      d ? businessDateLabel(new Date(d)) : 'sanasi yo‘q';
    return {
      summary: [
        `Reklama SMS jo‘natmalari: ${all.length} ta. Oxirgilari:`,
        ...all.slice(0, MAX_ROWS).map((c) => {
          const head = `- ${day(c.startedAt ?? c.sendAt ?? c.createdAt)}, «${clean(c.text, 50)}»: ${CAMPAIGN_UZ[c.status]}`;
          if (c.status === 'scheduled' || c.status === 'cancelled') return head;
          return [
            `${head}, mijozlar ${c.total} ta, jo‘natildi ${c.sent}, yetib bordi ${c.delivered}`,
            c.cost != null ? `narxi ${formatSom(Number(c.cost))}` : '',
            c.promo
              ? `kod bilan ${c.promo.days} kun ichida ${c.promo.orders} ta buyurtma, yopilganlari tushumi ${formatSom(c.promo.revenue)}`
              : 'matnda promokod yo‘q, shuning uchun qancha buyurtma olib kelgani sanalmaydi',
          ]
            .filter(Boolean)
            .join(', ');
        }),
      ].join('\n'),
    };
  }

  /** «E'lonlar» sahifasi bilan bitta hisob (`announcementStats`). */
  private async announcementsReport(user: AuthUser): Promise<ToolPayload> {
    const companyId = user.companyId!;
    const [rows, items, stopped] = await Promise.all([
      announcementStats(this.db, companyId),
      this.db.getRepository(Announcement).find({
        where: { companyId, articleId: IsNull() },
        order: { startsAt: 'DESC', createdAt: 'DESC' },
        take: MAX_ROWS,
      }),
      stoppedPromoCheck(this.db.manager, companyId),
    ]);
    if (!items.length) return { summary: 'E’lon hali qo‘yilmagan.' };
    const byId = new Map(rows.map((r) => [r.id, r]));
    return {
      summary: [
        `E’lonlar: ${rows.length} ta. Oxirgilari:`,
        ...items.map((a) => {
          const s = byId.get(a.id);
          const phase = announcementPhase(a);
          const live = phase === 'active' || phase === 'scheduled';
          const state =
            live && stopped(`${a.title} ${a.body}`)
              ? 'kodi ishlamagani uchun mijozga ko‘rinmayapti'
              : PHASE_UZ[phase];
          const sent = Number(s?.sent ?? 0);
          return [
            `- «${clean(a.title, 50)}» (${state}, ${businessDateLabel(a.startsAt)}): ko‘rgan ${s?.views ?? 0}, tugmani bosgan ${s?.clicks ?? 0}, murojaat ${s?.requests ?? 0}, buyurtma ${s?.orders ?? 0}`,
            Number(s?.later)
              ? `keyin boshqa yo‘l bilan bog‘langan ${s!.later}`
              : '',
            sent ? `botda yetgan ${sent}` : '',
          ]
            .filter(Boolean)
            .join(', ');
        }),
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
      return this.activePromotions();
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

  /**
   * Natijalar (raqam) huquq bilan, lekin AMALDAGI shart mijozga aytiladigan
   * gap: operator «aksiyangiz bormi?» ga javobsiz qolardi (2026-12-25).
   */
  private async activePromotions(): Promise<ToolPayload> {
    const now = (await this.promotions.list()).filter(
      (p) => p.status === 'active',
    );
    const rows = now.slice(0, MAX_ROWS).map((p) => {
      const reward =
        p.rewardType === 'percent'
          ? `${Number(p.rewardValue)}% chegirma`
          : `${formatSom(Number(p.rewardValue))} chegirma`;
      return [
        `- «${clean(p.name)}»: ${reward}`,
        p.code ? `kod ${clean(p.code, 32)}` : null,
        p.minOrderAmount
          ? `buyurtma ${formatSom(Number(p.minOrderAmount))} dan`
          : null,
        p.newCustomersOnly ? 'faqat yangi mijozga' : null,
        p.endsAt
          ? `${businessDateKey(new Date(p.endsAt)).split('-').reverse().join('.')} gacha`
          : null,
      ]
        .filter(Boolean)
        .join(', ');
    });
    return {
      summary: rows.length
        ? `Hozir amalda ${now.length} ta aksiya (mijozga aytish mumkin):\n${rows.join('\n')}\nNatijalar (nechta buyurtma, qancha chegirma) bu xodimga ochiq emas — so‘rasa shuni ayting.`
        : 'Hozir amaldagi aksiya yo‘q.',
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
