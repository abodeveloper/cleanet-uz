import { companyMoneyHidden } from '../../reports/company-money-visibility';
import { nearStaffText } from './near-staff';
import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, type Repository } from 'typeorm';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { CallDirection, CallStatus, UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { resolveDateRange } from '../../../common/utils/date-range.util';
import { serviceBaseItemName } from '../../../common/settings/service-catalog';
import { User } from '../../../entities/user.entity';
import { OrderQueryService } from '../../orders/order-query.service';
import { MarketingService } from '../../marketing/marketing.service';
import { CashCloseService } from '../../reports/cash-close.service';
import { placeLabelUz } from '../../ledger/money-transfer-notification';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { formatSom } from '../../../common/utils/money.util';
import { timeWindowLabel } from '../../../common/utils/time-window.util';
import { shiftDay } from '../analytics/business-stats-rules';
import { loadDayPlan, planCounts, type PlanLeg } from './day-plan.query';
import { TelephonyService } from '../../telephony/telephony.service';
import type { TelephonyCallsQueryDto } from '../../telephony/dto/telephony.dto';
import { ORDER_STAGE_LABEL_UZ } from '../health/stage-labels';
import { shortStamp } from './assistant-explore-tools.service';
import { areaOnly, clean, cleanNote } from './assistant-own-format';
import { maskPhone } from './assistant-message.util';
import { orderNavLink } from './assistant-nav-links';
import { resolveToolRange } from './assistant-period';
import { ROLE_LABELS } from './role-labels';
import type {
  AssistantDataToolName,
  AssistantNavLink,
  AssistantToolCall,
} from './assistant-tool.types';

export const TEAM_TOOL_NAMES = [
  'order_items',
  'calls_report',
  'staff_list',
  'day_plan',
  'cash_day',
  'ads_report',
] as const satisfies readonly AssistantDataToolName[];
export type TeamToolName = (typeof TEAM_TOOL_NAMES)[number];

export function isTeamTool(name: string): name is TeamToolName {
  return (TEAM_TOOL_NAMES as readonly string[]).includes(name);
}

type ToolPayload = { summary: string; links?: AssistantNavLink[] };

const LEG_UZ: Record<PlanLeg, string> = {
  pickup: 'olib kelish',
  delivery: 'yetkazish',
  visit: 'joyida yuvish',
};
const PLAN_MAX = 20;
const ITEMS_MAX = 15;
const STAFF_MAX = 80;

/** Buyurtma ichi, qo'ng'iroqlar va xodimlar ro'yxati — ekran servislaridan. */
@Injectable()
export class AssistantTeamToolsService {
  constructor(
    private readonly orderQuery: OrderQueryService,
    private readonly telephony: TelephonyService,
    // `UsersService` EMAS: UsersModule → AuthModule → TelegramBotModule → AI
    // aylanasi serverni ishga tushirmaydi (2026-12-24).
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly cashClose: CashCloseService,
    private readonly marketing: MarketingService,
  ) {}

  run(user: AuthUser, call: AssistantToolCall): Promise<ToolPayload> {
    switch (call.name as TeamToolName) {
      case 'order_items':
        return this.orderItems(user, call);
      case 'calls_report':
        return this.callsReport(call);
      case 'staff_list':
        return this.staffList(user, call);
      case 'day_plan':
        return this.dayPlan(user, call);
      case 'cash_day':
        return this.cashDay(user, call);
      case 'ads_report':
        return this.adsReport(user, call);
    }
  }

  /** «№ 12 da nechta gilam, o'lchami qancha, qayerda turibdi?» */
  private async orderItems(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const ref = call.params?.orderRef?.trim();
    if (!ref) throw new Error('orderRef parametri kerak');
    const found = await this.orderQuery.findAssistantSummary(ref, user);
    const order = await this.orderQuery.findOne(found.id);
    const items = order.items ?? [];
    const lines = items.slice(0, ITEMS_MAX).map((i) => {
      const w = Number(i.width) || 0;
      const l = Number(i.length) || 0;
      const area = Number(i.area) || 0;
      const size =
        w && l
          ? `${w} × ${l} m${area ? ` (${area} m²)` : ''}`
          : area
            ? `${area} m²`
            : (i.quantity ?? 1) > 1
              ? `${i.quantity} dona`
              : 'o‘lchami kiritilmagan';
      const washers = (i.washers ?? [])
        .filter((x) => x.approved)
        .map((x) => clean(x.worker?.fullName, 30))
        .filter(Boolean);
      const packer = clean(i.packager?.fullName, 30);
      return [
        `- ${clean(i.shortId, 20)}: ${i.service ? clean(serviceBaseItemName(i.service), 40) : 'buyum'}, ${size}`,
        `holati: ${ORDER_STAGE_LABEL_UZ[i.itemStatus] ?? i.itemStatus}`,
        i.isRewash
          ? `QAYTA YUVISHDA${i.rewashReason ? ` (sabab: ${cleanNote(i.rewashReason, 60)})` : ''}`
          : '',
        i.intakeLocation ? `qabul joyi ${clean(i.intakeLocation, 20)}` : '',
        i.dryingLocation ? `quritish joyi ${clean(i.dryingLocation, 20)}` : '',
        i.rackNumber ? `javon ${clean(i.rackNumber, 20)}` : '',
        washers.length ? `yuvgan: ${washers.join(', ')}` : '',
        packer ? `qadoqlagan: ${packer}` : '',
      ]
        .filter(Boolean)
        .join(', ');
    });
    const note = cleanNote(order.notes, 200);
    return {
      summary: [
        items.length
          ? `Buyurtma № ${found.orderNumber} ichida ${items.length} ta buyum:`
          : `Buyurtma № ${found.orderNumber}: buyumlar hali kiritilmagan (tsexga qabulda o‘lchanadi).`,
        ...lines,
        items.length > ITEMS_MAX
          ? `(yana ${items.length - ITEMS_MAX} ta buyum)`
          : '',
        note ? `Buyurtma izohi: ${note}` : 'Buyurtma izohi yo‘q.',
      ]
        .filter(Boolean)
        .join('\n'),
      links: [orderNavLink(found.id, found.orderNumber)],
    };
  }

  /** «Qo'ng'iroqlar tarixi» sahifasining o'z filtri bilan sanaladi. */
  private async callsReport(call: AssistantToolCall): Promise<ToolPayload> {
    const range = resolveToolRange(call.params, DateRangePeriod.TODAY);
    const dates = resolveDateRange(range.query);
    const base = {
      page: 1,
      limit: 1,
      ...(dates
        ? {
            dateFrom: dates.from.toISOString(),
            dateTo: dates.to.toISOString(),
          }
        : {}),
    };
    const ask = (q: Partial<TelephonyCallsQueryDto>) =>
      this.telephony.findAll({ ...base, ...q });
    const [all, incoming, answered, missed, outgoing, reached] =
      await Promise.all([
        ask({}),
        ask({ direction: CallDirection.INCOMING }),
        ask({
          direction: CallDirection.INCOMING,
          status: CallStatus.ANSWERED,
        }),
        ask({
          direction: CallDirection.INCOMING,
          status: CallStatus.MISSED,
          limit: 6,
        }),
        ask({ direction: CallDirection.OUTGOING }),
        ask({
          direction: CallDirection.OUTGOING,
          status: CallStatus.ANSWERED,
        }),
      ]);
    if (!all.meta.total) {
      return {
        summary: `Qo‘ng‘iroqlar (davr: ${range.label}): yozuv yo‘q. Telefoniya ulanmagan yoki shu davrda qo‘ng‘iroq bo‘lmagan.`,
      };
    }
    return {
      summary: [
        `Qo‘ng‘iroqlar (davr: ${range.label}): jami ${all.meta.total} ta.`,
        `- Kelgan: ${incoming.meta.total} ta, javob berilgan ${answered.meta.total}, javobsiz ${missed.meta.total}.`,
        `- Biz qilgan: ${outgoing.meta.total} ta, mijoz ko‘targan ${reached.meta.total}.`,
        missed.data.length ? 'Oxirgi javobsiz qo‘ng‘iroqlar:' : '',
        ...missed.data.map(
          (c) =>
            `- ${shortStamp(c.startedAt)}: ${clean(c.customer?.fullName, 30) || 'bazada yo‘q raqam'} (${maskPhone(c.callerNumber)})`,
        ),
        'Javobsiz qo‘ng‘iroqqa keyin qaytib telefon qilinganmi — «Murojaatlar» da ko‘rinadi.',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }

  /** Hisobi ochiq xodimlar: kim, qaysi lavozimda. Telefon va maosh chiqmaydi. */
  private async staffList(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const search = call.params?.staffSearch?.trim();
    const qb = this.userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.fullName', 'u.role'])
      .where('u.companyId = :companyId', { companyId: user.companyId })
      .andWhere('u.isActive = true');
    if (search) {
      qb.andWhere('u.fullName ILIKE :q', {
        q: `%${search.replace(/[%_\\]/g, '')}%`,
      });
    }
    const [people, total] = await qb
      .orderBy('u.fullName', 'ASC')
      .take(STAFF_MAX)
      .getManyAndCount();
    const rows = people.map((u) => ({
      name: clean(u.fullName, 40),
      role: u.role,
    }));
    if (!rows.length) {
      const staff = search
        ? await this.userRepo.find({
            where: { companyId: user.companyId!, isActive: true },
            select: ['id', 'fullName', 'role'],
          })
        : [];
      return {
        summary: search
          ? `«${clean(search, 30)}» bo‘yicha faol xodim topilmadi.${nearStaffText(search, staff, user)}`
          : 'Faol xodim yo‘q.',
      };
    }
    const byRole = new Map<UserRole, string[]>();
    for (const r of rows) {
      byRole.set(r.role, [...(byRole.get(r.role) ?? []), r.name]);
    }
    return {
      summary: [
        `Faol xodimlar${search ? ` («${clean(search, 30)}» bo‘yicha)` : ''}: ${total} ta.`,
        ...[...byRole].map(
          ([role, names]) =>
            `- ${ROLE_LABELS[role] ?? role} (${names.length}): ${names.join(', ')}`,
        ),
        total > STAFF_MAX ? `(ro‘yxatda birinchi ${STAFF_MAX} tasi)` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }

  private dayOf(call: AssistantToolCall): string {
    return call.params?.workDate ?? businessDateKey(new Date());
  }

  /** «Ertaga nechta yetkazish bor?» — kelishilgan vaqt bo'yicha. */
  private async dayPlan(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const day = this.dayOf(call);
    const own = [UserRole.DRIVER, UserRole.ON_SITE_WASHER].includes(user.role);
    const all = await loadDayPlan(this.db, user.companyId!, day);
    const rows = own ? all.filter((r) => r.staff_id === user.userId) : all;
    if (own && !rows.length) {
      return {
        summary: `${day} kuniga sizga biriktirilgan, vaqti kelishilgan ish yo‘q. Rejalashtiruvchi keyinroq qo‘shishi mumkin.`,
      };
    }
    if (!rows.length) {
      return {
        summary: `${day} kuniga kelishilgan olib kelish, yetkazish yoki joyiga borish yo‘q. Vaqti hali kelishilmagan buyurtmalar bu yerga kirmaydi.`,
      };
    }
    const c = planCounts(rows);
    const open = rows.filter((r) => !r.done);
    const free = open.filter((r) => !r.staff).length;
    return {
      summary: [
        `${day} kunining ${own ? 'SIZGA biriktirilgan ' : ''}rejasi: bajarilmagan ${open.length} ta (olib kelish ${c.pickups}, yetkazish ${c.deliveries}, joyida yuvish ${c.visits}), bajarilgan ${c.done} ta.`,
        free ? `Hali hech kimga berilmagan: ${free} ta.` : '',
        ...open.slice(0, PLAN_MAX).map((r) => {
          const when = timeWindowLabel({
            at: new Date(r.at),
            end: r.window_end ? new Date(r.window_end) : null,
            kind: r.window_kind,
          });
          return `- № ${r.order_number}, ${LEG_UZ[r.leg]}, ${when}, ${clean(r.customer, 30) || 'mijoz ismi yozilmagan'}, ${areaOnly(r.address) || 'manzil yozilmagan'}, ${r.staff ? clean(r.staff, 30) : 'HECH KIMGA BERILMAGAN'}`;
        }),
        open.length > PLAN_MAX ? `(yana ${open.length - PLAN_MAX} ta)` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      links: open.slice(0, 3).map((r) => orderNavLink(r.id, r.order_number)),
    };
  }

  /** «Yopilgan kunlar» sahifasi bilan bir hisob (`CashCloseService.history`). */
  private async cashDay(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const today = businessDateKey(new Date());
    const said = this.dayOf(call);
    const day = said > today ? today : said;
    const h = await this.cashClose.history(
      { from: shiftDay(day, -7), to: day },
      user,
    );
    const name = (p: (typeof h.rows)[number]['place']) =>
      clean(placeLabelUz(p.kind, p.userName ?? p.name), 40);
    const closed = h.rows.filter(
      (r) => r.date === day && r.status === 'closed',
    );
    const missed = h.rows.filter((r) => r.status === 'unclosed');
    return {
      summary: [
        closed.length
          ? `${day}: yopilgan kassalar ${closed.length} ta.`
          : `${day}: hali bironta kassa yopilmagan.`,
        ...closed.map((r) => {
          const diff = Number(r.difference ?? 0);
          return `- ${name(r.place)}: yopgan ${clean(r.closedByName, 30) || 'noma’lum'}, sanalgan ${formatSom(Number(r.counted ?? 0))}, ${
            diff === 0
              ? 'farq yo‘q'
              : `${diff < 0 ? 'KAM chiqqan' : 'ortiq chiqqan'} ${formatSom(Math.abs(diff))}${r.note ? ` (sababi: ${cleanNote(r.note, 80)})` : ''}`
          }`;
        }),
        missed.length
          ? `Oxirgi 7 kunda harakat bo‘lib, yopilmay qolgan: ${missed
              .slice(0, 6)
              .map((r) => `${r.date} ${name(r.place)}`)
              .join('; ')}`
          : 'Oxirgi 7 kunda pul harakati bo‘lib, yopilmay qolgan kun yo‘q. Bu «har kuni yopilgan» degani EMAS: harakatsiz kun yopilmaydi ham, kamchilik ham emas.',
      ].join('\n'),
    };
  }

  /** «Reklama» sahifasi bilan bir hisob (`MarketingService.list`). */
  private async adsReport(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const range = resolveToolRange(call.params, DateRangePeriod.LAST30);
    const r = await this.marketing.list(range.query);
    if (!r.campaigns.length) {
      return {
        summary:
          'Reklama hali kiritilmagan: rahbar «Reklama» sahifasida qo‘shsa, har biri nechta mijoz olib kelgani sanaladi.',
      };
    }
    const line = (s: {
      requests: number;
      converted: number;
      revenue: number;
    }) =>
      `murojaat ${s.requests}, buyurtma ${s.converted}, tushum ${formatSom(s.revenue)}`;
    const list = [...r.campaigns].sort(
      (a, b) => b.converted - a.converted || b.requests - a.requests,
    );
    return {
      summary: [
        `Reklamalar (davr: ${range.label}): jami sarf ${formatSom(list.reduce((s, c) => s + c.spend, 0))}.`,
        ...list
          .slice(0, 10)
          .map(
            (c) =>
              `- «${clean(c.name, 40)}» (${clean(c.channel, 20)}${c.archived ? ', arxivda' : ''}): ${line(c)}, sarf ${c.spend > 0 ? formatSom(c.spend) : 'kiritilmagan'}${c.costPerOrder ? `, bitta buyurtma ${formatSom(c.costPerOrder)} ga tushgan` : ''}`,
          ),
        // Reklamasizlarning jami puli — korxona tushumi, menejerga aytilmaydi.
        companyMoneyHidden(user.role)
          ? `- Reklamasiz kelganlar: murojaat ${r.organic.requests}, buyurtma ${r.organic.converted}`
          : `- Reklamasiz kelganlar: ${line(r.organic)}`,
      ].join('\n'),
    };
  }
}
