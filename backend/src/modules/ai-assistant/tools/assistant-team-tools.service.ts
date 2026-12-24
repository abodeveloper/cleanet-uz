import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { CallDirection, CallStatus, UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { resolveDateRange } from '../../../common/utils/date-range.util';
import { serviceBaseItemName } from '../../../common/settings/service-catalog';
import { User } from '../../../entities/user.entity';
import { OrderQueryService } from '../../orders/order-query.service';
import { TelephonyService } from '../../telephony/telephony.service';
import type { TelephonyCallsQueryDto } from '../../telephony/dto/telephony.dto';
import { ORDER_STAGE_LABEL_UZ } from '../health/stage-labels';
import { shortStamp } from './assistant-explore-tools.service';
import { clean, cleanNote } from './assistant-own-format';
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
] as const satisfies readonly AssistantDataToolName[];
export type TeamToolName = (typeof TEAM_TOOL_NAMES)[number];

export function isTeamTool(name: string): name is TeamToolName {
  return (TEAM_TOOL_NAMES as readonly string[]).includes(name);
}

type ToolPayload = { summary: string; links?: AssistantNavLink[] };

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
  ) {}

  run(user: AuthUser, call: AssistantToolCall): Promise<ToolPayload> {
    switch (call.name as TeamToolName) {
      case 'order_items':
        return this.orderItems(user, call);
      case 'calls_report':
        return this.callsReport(call);
      case 'staff_list':
        return this.staffList(user, call);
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
      return {
        summary: search
          ? `«${clean(search, 30)}» bo‘yicha faol xodim topilmadi.`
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
}
