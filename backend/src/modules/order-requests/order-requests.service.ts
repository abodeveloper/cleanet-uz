import { customerPerks } from '../bonus/customer-perks';
import { businessHour } from '../../common/utils/business-time.util';
import {
  joinKnownPeople,
  joinPersonLeads,
  mergeLeads,
  replyChatId,
} from './lead-merge';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  campaignForRecentCall,
  creditAdPeople,
} from '../marketing/marketing-attribution';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  Brackets,
  In,
  IsNull,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import {
  CustomerSource,
  NotificationCategory,
  NotificationChannel,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  UserRole,
} from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { PROMO_SMS_CONSENT_CLEARED } from '../sms/promo-sms-rules';
import {
  lapsedByRhythm,
  lapsedForStage,
  RHYTHM_MAX_SILENCE_DAYS,
} from '../ai-assistant/health/customer-health-rules';
import { loadCustomerHistories } from '../ai-assistant/health/customer-history.query';
import {
  REGULAR_MIN_COMPLETED,
  type CustomerStage,
} from '../../common/utils/customer-stage.util';
import {
  CUSTOMER_SUBMITTED_SOURCES,
  CustomerOrderRequest,
  ORDER_REQUEST_BLOCK_DAYS,
  ORDER_REQUEST_CALLING_MINUTES,
  type ContactChannel,
  type OrderRequestAttempt,
  type OrderRequestDeclineReason,
  type OrderRequestStatus,
} from '../../entities/customer-order-request.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import {
  OPEN_LEAD_STAGES,
  leadStage,
  leadStageSql,
  type LeadStage,
} from './lead-pipeline';
import {
  callbackOwedSql,
  leadLastTouchSql,
  leadOwedSql,
  leadSilentDaysSql,
  SILENT_REASON,
} from './lead-silence';
import { notificationEmoji } from '../notifications/notification-emoji';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { COPY, esc } from '../telegram-bot/telegram-copy';
import {
  formatBusinessDate,
  formatOrderWindow,
} from '../telegram-bot/telegram-order-format';
import type { CustomerFeedDraft } from '../notifications/customer-feed.service';
import { phoneMatchKey } from '../telephony/phone-match.util';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import { serviceAreaCheck } from '../../common/settings/service-area';
import { loadServiceArea } from '../../common/settings/service-area.query';
import {
  COMPANY_TIMINGS,
  COMPANY_TIMING_DEFAULTS,
  resolveTiming,
  type CompanyTimingRules,
} from '../../common/settings/timing-rules';
import {
  activeDeclineReasons,
  readLeadDeclineReasons,
  type LeadDeclineReasons,
} from '../../common/settings/lead-decline-reasons';
import { customerSchedule } from '../../common/settings/customer-schedule';
import { sanitizeCustomerBotSettings } from '../../common/settings/customer-bot';
import { workCalendarOf } from '../../common/settings/work-calendar';
import type {
  OrderRequestCallStartDto,
  OrderRequestOutcomeDto,
  OrderRequestsQueryDto,
} from './dto/order-request.dto';

const CLOSED: OrderRequestStatus[] = [
  'converted',
  'declined',
  'not_order',
  'fake',
  'unreachable',
  'cancelled',
];

/** Qayta qo'ng'iroq eslatmasi shuncha vaqtdan eski bo'lsa yuborilmaydi. */
const CALLBACK_REMINDER_WINDOW_MS = 2 * 60 * 60_000;

/**
 * «Murojaatlar» — mijoz Telegram botdan yuborgan buyurtma so'rovlari.
 *
 * Oqim: operator «Qo'ng'iroq qilish» ni bosadi (kartada «X hozir qo'ng'iroq
 * qilyapti» chiqadi), so'ng NATIJANI yozadi:
 * - kelishildi → buyurtma formasi; buyurtma saqlanganda so'rov O'ZI
 *   `converted` bo'ladi (`convertForOrder`, navbat handler'idan);
 * - javob bermadi → urinish yoziladi, mijozga botda xabar;
 *   `LEAD_CALL_ATTEMPTS` (sozlama) dan keyin `unreachable` bo'lib yopiladi;
 * - keyinroq → qayta qo'ng'iroq vaqti, o'sha payt eslatma;
 * - voz kechdi → sabab kodi bilan yopiladi, mijozga xushmuomala xabar;
 * - soxta → yopiladi, chat `ORDER_REQUEST_BLOCK_DAYS` kun to'siladi va shu
 *   so'rov bilan yaratilgan buyurtmasiz mijoz bazadan tozalanadi.
 * Avval bitta «Rad etish» tugmasi shu beshtasini aralashtirardi va mijoz
 * qorong'ida qolardi (foydalanuvchi rad etgan).
 */
import {
  INBOX_ACTIVE,
  INBOX_CHANNELS,
  INBOX_GROUPS,
  INBOX_SCOPES,
  INBOX_VIEWS,
  inboxGroupSql,
  type InboxGroup,
  type InboxListView,
  inboxScopeWhere,
  type InboxScope,
  channelWaitingSql,
  inboxAiActiveSql,
  inboxViewWhere,
  inboxWaitingSql,
  type InboxChannel,
  type InboxView,
  inboxNeed,
  inboxStart,
  type InboxTodo,
} from './request-inbox';
import {
  BOARD_COLUMNS,
  boardCardsSql,
  boardCountsSql,
  boardDays,
  type BoardCardRow,
  type BoardColumnKey,
  type BoardCountRow,
} from './lead-board';
import {
  LEAD_SIGNALS_SQL,
  leadHolders,
  OPEN_LEADS_SQL,
  ownerLine,
  todoLead,
  type OpenLeadRow,
  type TodoLead,
} from './lead-overview';
import {
  replyClockOf,
  replyOpen,
  replyTimes,
  type ReplyClock,
} from './reply-deadline';
import { isUserOnline } from '../../common/utils/user-presence.util';

/**
 * Qayta qo'ng'iroq eslatmasi: bitta murojaat — ismi va telefoni bilan,
 * o'sha murojaat ochiladi; bir nechta — bitta xabar, ismlar ro'yxati,
 * «Vaqti keldi» ochiladi.
 */
export function callbackReminderNotification(
  recipientId: string,
  items: Pick<CustomerOrderRequest, 'id' | 'customerName' | 'customerPhone'>[],
): RoutedNotification {
  if (items.length === 1) {
    const r = items[0];
    return {
      recipientId,
      category: NotificationCategory.TASK,
      type: 'order_request_callback',
      title: "Murojaat: qayta qo'ng'iroq vaqti keldi",
      body: [
        r.customerName ? `Mijoz: ${r.customerName}` : null,
        r.customerPhone ? `Tel: ${r.customerPhone}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      data: {
        requestId: r.id,
        url: `/order-requests?scope=mine&view=due&id=${r.id}`,
        msg: 'order_request_callback',
        ...(r.customerName ? { customerName: r.customerName } : {}),
        ...(r.customerPhone ? { phone: r.customerPhone } : {}),
      },
    };
  }
  const names = items.map((r) => r.customerName || r.customerPhone || 'Mijoz');
  return {
    recipientId,
    category: NotificationCategory.TASK,
    type: 'order_request_callback',
    title: `${items.length} ta mijozga qayta qo'ng'iroq vaqti keldi`,
    body:
      names.slice(0, 8).join(' · ') +
      (names.length > 8 ? ` · yana ${names.length - 8} kishi` : ''),
    data: {
      url: '/order-requests?scope=mine&view=due',
      msg: 'order_request_callbacks',
      count: items.length,
      people: names.map((name) => ({ name })),
    },
  };
}

@Injectable()
export class OrderRequestsService {
  private readonly logger = new Logger(OrderRequestsService.name);

  constructor(
    @InjectRepository(CustomerOrderRequest)
    private readonly repo: Repository<CustomerOrderRequest>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly tenantService: TenantService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  // ─── O'qish ──────────────────────────────────────────────────────────

  async list(query: OrderRequestsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    // Bosqich (lead jarayoni) — `view` eski mijozlar uchun qoladi.
    const stage: LeadStage | null = query.stage ?? null;
    const view = stage
      ? stage === 'closed'
        ? 'closed'
        : 'open'
      : (query.view ?? 'open');
    const { page, limit, skip } = resolvePagination(query);
    const qb = this.repo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.customer', 'customer')
      .leftJoinAndSelect('r.order', 'order')
      .leftJoinAndSelect('r.handledBy', 'handledBy')
      .leftJoinAndSelect('r.callingBy', 'callingBy')
      .where('r.companyId = :companyId', { companyId });
    if (view === 'open') {
      // Navbat tartibi: vaqti KELGANLAR (yangi so'rov yoki vaqti yetgan
      // qayta qo'ng'iroq) eng uzoq kutgani tepada; kelajakdagi qayta
      // qo'ng'iroqlar pastda — ular hozir ish emas.
      // Ifoda select'ga NOMLI ustun bo'lib qo'shiladi: skip/take + join'da
      // TypeORM orderBy'dagi xom ifodani «alias.ustun» deb o'qib yiqiladi
      // («"CASE WHEN r" alias was not found»).
      qb.andWhere('r.status = :status', { status: 'pending' })
        .addSelect(
          'CASE WHEN r.callback_at IS NOT NULL AND r.callback_at > now() THEN 1 ELSE 0 END',
          'later_rank',
        )
        .addSelect('COALESCE(r.callback_at, r.created_at)', 'due_at')
        .orderBy('later_rank', 'ASC')
        .addOrderBy('due_at', 'ASC');
    } else {
      qb.andWhere('r.status IN (:...statuses)', { statuses: CLOSED }).orderBy(
        'r.updatedAt',
        'DESC',
      );
    }
    if (query.source) {
      qb.andWhere('r.source = :source', { source: query.source });
    }
    if (stage && stage !== 'closed') {
      qb.andWhere(`(${leadStageSql('r')}) = :stage`, { stage });
    }
    if (query.mine) {
      qb.andWhere('r.owner_id = :me', { me: query.mine });
    }
    const [items, total] = await qb.skip(skip).take(limit).getManyAndCount();
    const history = await this.customerHistory(companyId, items);
    const area = await loadServiceArea(this.repo.manager, companyId);
    const lead = await this.leadContext(items);
    return {
      ...buildPaginatedResult(
        items.map((r) => this.toView(r, history, area, lead)),
        total,
        page,
        limit,
      ),
      counts: await this.counts(),
      stageCounts: await this.stageCounts(companyId, query.source ?? null),
    };
  }

  /**
   * «Bosqichlar» ko'rinishi. Ochiq murojaatlar holati bo'yicha (`leadStage` —
   * ro'yxatdagi bilan BIR qoida), yopilganlar oxirgi `days` kunda natijasi
   * bo'yicha: buyurtma ochildi / boshqa natija. `me` — operatorning «Meniki» si
   * (`lead-board.ts`); operatorga 2026-12-27 da ochildi, «Hammasi» ni u ro'yxatda
   * baribir ko'rardi.
   */
  async board(days = 7, me: string | null = null) {
    const companyId = this.tenantService.requireCompanyId();
    const span = boardDays(days);
    const cards: BoardCardRow[] = await this.repo.query(
      boardCardsSql(Boolean(me)),
      [companyId, span, me],
    );
    const found = cards.length
      ? await this.repo.find({
          where: { companyId, id: In(cards.map((c) => c.id)) },
          relations: {
            customer: true,
            order: true,
            handledBy: true,
            callingBy: true,
          },
        })
      : [];
    const history = await this.customerHistory(companyId, found);
    const area = await loadServiceArea(this.repo.manager, companyId);
    const lead = await this.leadContext(found);
    const clock = await this.replyClock(companyId);
    const views = new Map(
      found.map((r) => [r.id, this.toView(r, history, area, lead)]),
    );
    return {
      days: span,
      columns: BOARD_COLUMNS.map((key) => {
        const rows = cards.filter((c) => c.col === key);
        return {
          key,
          count: Number(rows[0]?.total ?? 0),
          items: rows.flatMap((c) => {
            const view = views.get(c.id);
            if (!view) return [];
            // Kim kutib qolgani kartaning o'zida ko'rinsin.
            const since = c.waiting_since
              ? new Date(c.waiting_since).toISOString()
              : null;
            return [
              { ...view, waitingSince: since, ...replyTimes(since, clock) },
            ];
          }),
        };
      }),
    };
  }

  /** Operator bosh sahifasidagi bosqich kartalari: o'zining sonlari. */
  async myStages(userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const rows: BoardCountRow[] = await this.repo.query(boardCountsSql(true), [
      companyId,
      boardDays(7),
      userId,
    ]);
    const of = (key: BoardColumnKey) => rows.find((r) => r.col === key);
    const total = (key: BoardColumnKey) => Number(of(key)?.total ?? 0);
    const next = of('later')?.next_call;
    return {
      new: total('new'),
      working: total('working'),
      /** «Ishlanmoqda» dan nechtasiga javob yoki qo'ng'iroq kerak. */
      workingNeed: Number(of('working')?.need ?? 0),
      later: total('later'),
      nextCallAt: next ? new Date(next).toISOString() : null,
      converted: total('converted'),
    };
  }

  /**
   * Bosqich sonlari (tablar) — manba filtri bilan, toifasiz. Yakunlangan —
   * hammasi. Bitta so'rov: bosqich ifodasi bo'yicha guruh.
   */
  async stageCounts(
    companyId: string,
    source: string | null,
  ): Promise<Record<LeadStage, number>> {
    const rows: { stage: LeadStage; n: string }[] = await this.repo
      .createQueryBuilder('r')
      .select(`(${leadStageSql('r')})`, 'stage')
      .addSelect('COUNT(*)', 'n')
      .where('r.companyId = :companyId', { companyId })
      .andWhere(source ? 'r.source = :source' : '1=1', { source })
      .groupBy('stage')
      .getRawMany();
    const out = Object.fromEntries(
      [...OPEN_LEAD_STAGES, 'closed'].map((s) => [s, 0]),
    ) as Record<LeadStage, number>;
    for (const r of rows) out[r.stage] = Number(r.n) || 0;
    return out;
  }

  async stageCountsForTenant(source: string | null) {
    return this.stageCounts(this.tenantService.requireCompanyId(), source);
  }

  /** Ko'rinish uchun: mas'ullar ismi va AI javob yozgan murojaatlar. */
  private async leadContext(
    items: CustomerOrderRequest[],
  ): Promise<LeadContext> {
    const ownerIds = [
      ...new Set(items.map((r) => r.ownerId).filter(Boolean)),
    ] as string[];
    const owners = new Map<string, string>();
    const ownerAvatars = new Map<string, string | null>();
    if (ownerIds.length) {
      const users = await this.userRepo.find({
        where: { id: In(ownerIds) },
        select: ['id', 'fullName', 'avatarUrl'],
      });
      for (const u of users) {
        owners.set(u.id, u.fullName);
        ownerAvatars.set(u.id, u.avatarUrl ?? null);
      }
    }
    const igIds = items
      .filter((r) => r.source === 'instagram')
      .map((r) => r.id);
    const aiReplied = new Set<string>();
    if (igIds.length) {
      const rows: { request_id: string }[] = await this.repo.query(
        `SELECT DISTINCT request_id FROM instagram_messages
          WHERE request_id = ANY($1) AND by_ai`,
        [igIds],
      );
      for (const r of rows) aiReplied.add(r.request_id);
    }
    const callAttempts = items.length
      ? await this.callAttempts(items[0].companyId)
      : undefined;
    return { owners, ownerAvatars, aiReplied, callAttempts };
  }

  /** Mijoz necha marta ko'tarmasa murojaat yopiladi (sozlama). */
  async callAttempts(companyId: string): Promise<number> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules'],
    });
    return resolveTiming(
      COMPANY_TIMINGS.LEAD_CALL_ATTEMPTS,
      company?.timingRules,
    );
  }

  async declineReasons(companyId: string): Promise<LeadDeclineReasons> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'leadDeclineReasons'],
    });
    return readLeadDeclineReasons(company?.leadDeclineReasons);
  }

  /** Oyna ochiq turganda sabab o'chirilgan yoki begona kod — saqlanmaydi. */
  async checkDeclineReason(companyId: string, code: string): Promise<void> {
    const active = activeDeclineReasons(await this.declineReasons(companyId));
    if (!active.some((a) => a.code === code)) {
      throw new BadRequestException(
        'Bu sabab sozlamalarda o‘chirilgan. Sahifani yangilab, boshqasini tanlang',
      );
    }
  }

  /**
   * Manba chiplari — joriy bo'lim (ochiq / ko'rib chiqilgan) ichida.
   * Bot so'rovi, javobsiz qo'ng'iroq va operator qayta qo'ng'irog'i bitta
   * navbatda turadi; chip ularni ajratib ko'rsatadi.
   */
  async sourceCounts(view: 'open' | 'closed'): Promise<Record<string, number>> {
    const companyId = this.tenantService.requireCompanyId();
    const rows: { source: string; n: string }[] = await this.repo
      .createQueryBuilder('r')
      .select('r.source', 'source')
      .addSelect('COUNT(*)', 'n')
      .where('r.companyId = :companyId', { companyId })
      .andWhere(
        view === 'open' ? "r.status = 'pending'" : 'r.status IN (:...statuses)',
        { statuses: CLOSED },
      )
      .groupBy('r.source')
      .getRawMany();
    return Object.fromEntries(rows.map((r) => [r.source, Number(r.n) || 0]));
  }

  /**
   * Bitta so'rov — buyurtma formasida MA'LUMOTNOMA bo'lib ko'rsatiladi
   * («Kelishildi» → `/orders/new?requestId=`). Ilgari so'rov matni buyurtma
   * izohiga yozib yuborilardi va eskirgan narsa («Olib ketish:
   * Qo'ng'iroqda kelishiladi») haydovchi kartasida qolib ketardi.
   */
  async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const r = await this.repo.findOne({
      where: { id, companyId },
      relations: ['customer', 'order', 'handledBy', 'callingBy'],
    });
    if (!r) throw new NotFoundException("So'rov topilmadi");
    const history = await this.customerHistory(companyId, [r]);
    return {
      ...this.toView(
        r,
        history,
        await loadServiceArea(this.repo.manager, companyId),
        await this.leadContext([r]),
      ),
      // Murojaat «Murojaatlar» ning QAYSI bo'limida — ro'yxat bilan bir qoida
      // (`inboxViewWhere`). Tanlangan murojaat joriy tabda bo'lmasa ekran shuni
      // aytadi (bo'sh ro'yxat yonida ochiq yozishma chalkashtirardi).
      inboxView: await this.inboxViewOf(companyId, r.id),
      channelWaiting: await this.channelWaitingOf(r),
      // «Kim bu?» — murojaat kartasining o'ng ustuni (2026-11-20): bosqich,
      // oxirgi buyurtma, qarz, qayerdan kelgani va bahosi bir joyda.
      profile: r.customer
        ? await this.customerProfile(companyId, r.customer)
        : null,
    };
  }

  /** Ikki kanalli ochiq murojaatda javob kutayotgan kanallar. */
  private async channelWaitingOf(
    r: CustomerOrderRequest,
  ): Promise<{ telegram: Date | null; instagram: Date | null } | null> {
    if (r.status !== 'pending' || !r.instagramSenderId || !replyChatId(r)) {
      return null;
    }
    const [row]: { telegram: Date | null; instagram: Date | null }[] =
      await this.repo.query(
        `SELECT ${channelWaitingSql('telegram')} AS telegram,
                ${channelWaitingSql('instagram')} AS instagram
           FROM customer_order_requests r WHERE r.id = $1`,
        [r.id],
      );
    return row ?? null;
  }

  private async inboxViewOf(
    companyId: string,
    id: string,
  ): Promise<InboxView | null> {
    const cases = INBOX_VIEWS.map(
      (v) => `WHEN ${inboxViewWhere(v, '$3::uuid')} THEN '${v}'`,
    ).join(' ');
    const [row]: { view: InboxView | null }[] = await this.repo.query(
      `SELECT CASE ${cases} ELSE NULL END AS view
         ${INBOX_FROM}
        WHERE r.company_id = $1 AND r.id = $2 AND ($3::uuid IS NULL OR true)`,
      [companyId, id, null],
    );
    return row?.view ?? null;
  }

  /** Odam haqida qisqa ma'lumot — bosqich `customer-stage.util` qoidasi bilan. */
  private async customerProfile(companyId: string, c: Customer) {
    const [agg]: {
      orders: string;
      completed: string;
      dates: Array<Date | string> | null;
      rating_avg: string | null;
      rating_n: string;
    }[] = await this.orderRepo.query(
      `SELECT COUNT(*) FILTER (WHERE o.status <> 'cancelled') AS orders,
              COUNT(*) FILTER (WHERE o.status = 'completed') AS completed,
              array_agg(o.created_at) FILTER (
                WHERE o.status = 'completed'
                  AND o.created_at >= now() - interval '900 days') AS dates,
              AVG(o.customer_rating) AS rating_avg,
              COUNT(o.customer_rating) AS rating_n
         FROM orders o
        WHERE o.company_id = $1 AND o.customer_id = $2`,
      [companyId, c.id],
    );
    const [last]: {
      id: string;
      order_number: number;
      status: string;
      created_at: Date;
    }[] = await this.orderRepo.query(
      `SELECT id, order_number, status, created_at FROM orders
        WHERE company_id = $1 AND customer_id = $2
        ORDER BY created_at DESC LIMIT 1`,
      [companyId, c.id],
    );
    const campaign: { name: string }[] = c.campaignId
      ? await this.orderRepo.query(
          `SELECT name FROM marketing_campaigns WHERE id = $1 AND company_id = $2`,
          [c.campaignId, companyId],
        )
      : [];
    const orders = Number(agg?.orders) || 0;
    const completed = Number(agg?.completed) || 0;
    const dates = (agg?.dates ?? []).map((d) => new Date(d).toISOString());
    const now = new Date();
    let stage: CustomerStage = orders === 0 ? 'lead' : 'customer';
    if (completed >= REGULAR_MIN_COMPLETED) {
      const lastAt = Math.max(0, ...dates.map((d) => Date.parse(d)));
      const silent =
        !dates.length ||
        now.getTime() - lastAt > RHYTHM_MAX_SILENCE_DAYS * 86_400_000;
      const lapsed =
        silent ||
        (dates.length >= REGULAR_MIN_COMPLETED &&
          lapsedByRhythm(
            [{ id: c.id, name: '', orderDates: dates, spent: 0 }],
            now,
          ).length > 0);
      stage = lapsed ? 'lapsed' : 'regular';
    }
    const debt = Number(c.debtBalance) || 0;
    return {
      stage,
      ordersCount: orders,
      lastOrder: last
        ? {
            id: last.id,
            orderNumber: Number(last.order_number),
            status: last.status,
            createdAt: last.created_at,
          }
        : null,
      debt: debt > 0 ? debt : 0,
      debtDueAt: debt > 0 ? c.debtDueAt : null,
      source: c.source,
      sourceNote: c.sourceNote,
      // Manba so'ralmagan (eski yoki tizim yaratgan karta) — ishonchsiz.
      sourceAsked: !!c.sourceAskedAt,
      campaignName: campaign[0]?.name ?? null,
      rating:
        Number(agg?.rating_n) > 0
          ? {
              avg: Math.round(Number(agg!.rating_avg) * 10) / 10,
              count: Number(agg!.rating_n),
            }
          : null,
      telegramLinked: !!c.telegramChatId,
      perks: await customerPerks(this.repo.manager, companyId, c.id),
      phone2: c.phoneNumber2 ?? null,
    };
  }

  /**
   * Odamning HAMMA murojaati (eng yangisi tepada) — mijoz kartasidagi
   * «Murojaatlar» tabi: qachon qiziqdi, qayerdan, natija va sababi.
   */
  /**
   * Kiruvchi qo'ng'iroq kartasi (2026-11-20, 2-bosqich): kim qo'ng'iroq
   * qilyapti, ochiq murojaati, oxirgi buyurtmasi. Qo'ng'iroq raqami bazadagi
   * mijozga mos kelmasa — faqat raqam («Yangi raqam»).
   */
  async callContext(callId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const [call]: {
      id: string;
      caller_number: string;
      customer_id: string | null;
      status: string;
      operator_id: string | null;
      started_at: Date;
    }[] = await this.repo.manager.query(
      `SELECT id, caller_number, customer_id, status, operator_id, started_at
         FROM telephony_calls WHERE id = $1 AND company_id = $2`,
      [callId, companyId],
    );
    if (!call) throw new NotFoundException('Qo‘ng‘iroq topilmadi');
    const customer = call.customer_id
      ? await this.customerRepo.findOne({
          where: { id: call.customer_id, companyId },
          select: [
            'id',
            'fullName',
            'phoneNumber',
            'phoneNumber2',
            'nameUnknown',
          ],
        })
      : null;
    const open = customer ? await this.findOpenFor(companyId, customer) : null;
    const [orders]: {
      n: string;
      last_id: string | null;
      last_no: number | null;
      last_status: string | null;
    }[] = customer
      ? await this.repo.manager.query(
          `SELECT COUNT(*) FILTER (WHERE status <> 'cancelled') AS n,
                    (ARRAY_AGG(id ORDER BY created_at DESC))[1] AS last_id,
                    (ARRAY_AGG(order_number ORDER BY created_at DESC))[1] AS last_no,
                    (ARRAY_AGG(status ORDER BY created_at DESC))[1] AS last_status
               FROM orders WHERE company_id = $1 AND customer_id = $2`,
          [companyId, customer.id],
        )
      : [{ n: '0', last_id: null, last_no: null, last_status: null }];
    return {
      callId: call.id,
      phone: call.caller_number,
      status: call.status,
      operatorId: call.operator_id,
      startedAt: call.started_at,
      customer: customer
        ? {
            id: customer.id,
            name: customer.nameUnknown ? null : customer.fullName,
            phoneNumber: customer.phoneNumber,
          }
        : null,
      openRequest: open
        ? { id: open.id, source: open.source, createdAt: open.createdAt }
        : null,
      ordersCount: Number(orders?.n ?? 0),
      lastOrder: orders?.last_id
        ? {
            id: orders.last_id,
            orderNumber: orders.last_no,
            status: orders.last_status,
          }
        : null,
    };
  }

  /**
   * «Qo'ng'iroq keldi» (2026-11-21, foydalanuvchi bilan kelishilgan: bitta
   * odam → bitta murojaat → bitta ish joyi). Raqam kimniki, ochiq murojaati
   * bormi; raqam bazada bo'lmasa — bugun va kecha RAQAMSIZ yozganlar
   * (Instagram, Telegram): ko'pincha mijoz avval yozib, keyin telefon qiladi.
   * Hech narsa yozmaydi.
   */
  async phoneLookup(rawPhone: string) {
    const companyId = this.tenantService.requireCompanyId();
    const phone = normalizeUzPhone(rawPhone);
    if (!phone) throw new BadRequestException('Telefon raqam noto‘g‘ri');
    const customer = await this.customerByPhone(companyId, phone);
    const open = customer ? await this.findOpenFor(companyId, customer) : null;
    const candidates = customer ? [] : await this.unphonedCandidates(companyId);
    // Oynada odamni tanish uchun: nechta buyurtma, oxirgisi qaysi.
    const [orders]: { n: string; last_no: number | null }[] = customer
      ? await this.repo.manager.query(
          `SELECT COUNT(*) FILTER (WHERE status <> 'cancelled') AS n,
                  (ARRAY_AGG(order_number ORDER BY created_at DESC))[1] AS last_no
             FROM orders WHERE company_id = $1 AND customer_id = $2`,
          [companyId, customer.id],
        )
      : [{ n: '0', last_no: null }];
    return {
      phone,
      customer: customer
        ? {
            id: customer.id,
            name: customer.nameUnknown ? null : customer.fullName,
            ordersCount: Number(orders?.n ?? 0),
            lastOrderNumber: orders?.last_no ?? null,
            perks: await customerPerks(
              this.repo.manager,
              companyId,
              customer.id,
            ),
          }
        : null,
      openRequest: open
        ? { id: open.id, source: open.source, createdAt: open.createdAt }
        : null,
      candidates,
    };
  }

  /**
   * Qo'ng'iroqni boshlash: «Shu odam» tanlangan bo'lsa — raqam o'sha
   * murojaatga bog'lanadi; aks holda odamning ochiq murojaati, u ham bo'lmasa
   * yangisi (`source = 'call'`, operator mas'ul). Har holda tarixga «Qo'ng'iroq
   * keldi» yoziladi va «qo'ng'iroq qilyapti» belgisi qo'yiladi. Natija
   * odatdagidek «Natijani yozish» oynasidan — bu yerda yozilmaydi.
   */
  async startCall(dto: OrderRequestCallStartDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const phone = normalizeUzPhone(dto.phone ?? '');
    if (!phone) throw new BadRequestException('Telefon raqam noto‘g‘ri');
    const key = phoneMatchKey(phone)!;
    const actor = await this.userRepo.findOne({
      where: { id: user.userId },
      select: ['id', 'fullName'],
    });
    const now = new Date();
    const attempt: OrderRequestAttempt = {
      at: now.toISOString(),
      byId: user.userId,
      byName: actor?.fullName ?? null,
      result: 'call_in',
    };

    let id: string;
    if (dto.requestId) {
      // Faqat RAQAMSIZ, odamsiz ochiq murojaat tanlanadi — aks holda
      // `attachPhoneFor` boshqa odamning raqamini almashtirib yuborardi.
      const target = await this.repo.findOne({
        where: { id: dto.requestId, companyId, status: 'pending' },
        select: ['id', 'customerId', 'customerPhone'],
      });
      if (!target) throw this.notOpen();
      if (target.customerId || target.customerPhone?.trim()) {
        throw new BadRequestException(
          'Bu murojaatda raqam allaqachon bor — ro‘yxatdan qayta tanlang',
        );
      }
      // Raqam boshqa odamniki bo'lsa — tanlov xato, jim bog'lanmaydi.
      if (await this.customerByPhone(companyId, phone)) {
        throw new BadRequestException(
          'Bu raqam bazada boshqa odamga yozilgan — ro‘yxatdan tanlamang',
        );
      }
      await this.attachPhoneFor(companyId, dto.requestId, phone);
      id = dto.requestId;
    } else {
      id = await this.repo.manager.transaction(async (manager) => {
        // Botdagi `submit` va javobsiz qo'ng'iroq bilan BIR qulf.
        await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
          `bot-request:${companyId}:${key}`,
        ]);
        let customer = await this.customerByPhone(companyId, phone, manager);
        const open = customer
          ? await this.findOpenFor(companyId, customer)
          : null;
        if (open) return open.id;
        let isNew = false;
        if (!customer) {
          customer = await manager.save(
            manager.create(Customer, {
              companyId,
              fullName: phone,
              nameUnknown: true,
              phoneNumber: phone,
              source: CustomerSource.PHONE,
            }),
          );
          isNew = true;
        }
        const row = this.callRow(
          companyId,
          { customer, userId: user.userId, isNewCustomer: isNew },
          now,
          { status: 'pending' },
        );
        const saved = await manager.save(row);
        return saved.id;
      });
    }

    const request = await this.repo.findOne({
      where: { id, companyId, status: 'pending' },
    });
    if (!request) throw this.notOpen();
    await this.repo.update(
      { id },
      {
        attemptLog: [...(request.attemptLog ?? []), attempt],
        callingById: user.userId,
        callingAt: now,
        // Operator telefonda gaplashyapti — birinchi bog'lanish shu payt.
        // Aks holda murojaat «Javob kutmoqda» ga tushib, «Mijoz javob
        // kutmoqda» degan yolg'on holat chiqardi.
        ...(request.firstContactAt
          ? {}
          : { firstContactAt: now, firstContactById: user.userId }),
      },
    );
    await this.claimIfFree(companyId, id, user.userId);
    return { id };
  }

  /** Raqam bo'yicha odam (asosiy yoki ikkinchi raqam). */
  private customerByPhone(
    companyId: string,
    phone: string,
    manager = this.repo.manager,
  ): Promise<Customer | null> {
    const key = phoneMatchKey(phone);
    if (!key) return Promise.resolve(null);
    return manager
      .getRepository(Customer)
      .createQueryBuilder('c')
      .where('c.companyId = :companyId', { companyId })
      .andWhere(
        new Brackets((w) => {
          w.where(
            "RIGHT(regexp_replace(c.phone_number, '\\D', '', 'g'), 9) = :key",
            { key },
          ).orWhere(
            "RIGHT(regexp_replace(COALESCE(c.phone_number2, ''), '\\D', '', 'g'), 9) = :key",
            { key },
          );
        }),
      )
      .getOne();
  }

  /**
   * Bugun va kecha (Toshkent) yozgan, raqami yo'q, ochiq murojaatlar — eng
   * yangisi tepada, oxirgi xabari bilan.
   */
  private async unphonedCandidates(companyId: string) {
    const rows: {
      id: string;
      source: string;
      created_at: Date;
      customer_name: string | null;
      instagram_username: string | null;
      instagram_profile_pic: string | null;
      comment: string | null;
      services: { name: string }[] | null;
      last_text: string | null;
      last_at: Date | null;
    }[] = await this.repo.manager.query(
      `SELECT r.id, r.source, r.created_at, r.customer_name, r.instagram_username,
              r.instagram_profile_pic, r.comment, r.services,
              lm.text AS last_text, lm.sent_at AS last_at
         FROM customer_order_requests r
         LEFT JOIN LATERAL (
           SELECT m.text, m.sent_at FROM (
             SELECT text, sent_at FROM instagram_messages
              WHERE request_id = r.id AND direction = 'in'
             UNION ALL
             SELECT text, sent_at FROM telegram_chat_messages
              WHERE request_id = r.id AND direction = 'in'
           ) m ORDER BY m.sent_at DESC LIMIT 1
         ) lm ON TRUE
        WHERE r.company_id = $1
          AND r.status = 'pending'
          AND r.merged_into_id IS NULL
          AND r.customer_id IS NULL
          AND COALESCE(r.customer_phone, '') = ''
          AND r.source IN ('instagram', 'telegram', 'bot_chat')
          -- Oxirgi YOZGAN payti bo'yicha (murojaat 5 kun oldin ochilgan,
          -- bugun yana yozgan odam ham chiqsin), xabar bo'lmasa — ochilgan.
          AND (COALESCE(lm.sent_at,
                        r.created_at AT TIME ZONE current_setting('TimeZone'))
                 AT TIME ZONE 'Asia/Tashkent')::date
              >= (now() AT TIME ZONE 'Asia/Tashkent')::date - 1
        ORDER BY COALESCE(lm.sent_at, r.created_at) DESC
        LIMIT 8`,
      [companyId],
    );
    return rows.map((r) => ({
      id: r.id,
      source: r.source,
      name:
        r.customer_name ??
        (r.instagram_username ? `@${r.instagram_username}` : null),
      profilePic: r.instagram_profile_pic,
      preview:
        r.last_text ??
        r.comment ??
        ((r.services ?? []).map((s) => s.name).join(', ') || null),
      at: r.last_at ?? r.created_at,
    }));
  }

  async forCustomer(customerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const items = await this.repo.find({
      where: { companyId, customerId },
      relations: ['customer', 'order', 'handledBy', 'callingBy'],
      order: { createdAt: 'DESC' },
      take: 50,
    });
    const history = await this.customerHistory(companyId, items);
    const area = await loadServiceArea(this.repo.manager, companyId);
    const lead = await this.leadContext(items);
    return items.map((r) => this.toView(r, history, area, lead));
  }

  /**
   * «Murojaatlar» ish joyi — hamma kanal bitta ro'yxatda, ko'rinish va kanal
   * filtri bilan (`request-inbox.ts`). Tartib: eng uzoq kutgan tepada; kutish
   * yo'q bo'lsa — oxirgi harakat. Har qatorda oddiy murojaat ko'rinishi
   * (`toView`) va ro'yxat uchun qo'shimcha: kutish, AI holati, oxirgi xabar.
   */
  async inbox(query: {
    view: InboxListView;
    scope?: InboxScope;
    channel?: InboxChannel;
    q?: string;
    owner?: string;
    page?: number;
    limit?: number;
    userId: string;
    role?: UserRole;
  }) {
    const companyId = this.tenantService.requireCompanyId();
    const scope: InboxScope = query.scope ?? 'all';
    const params: unknown[] = [companyId, query.userId];
    // «Mas'ul» filtri — faqat «Hammasi» doirasida (rahbar, menejer): boshqa
    // doiraning o'zi mas'ulni belgilaydi.
    const owner = scope === 'all' ? query.owner : undefined;
    if (owner && owner !== 'none') params.push(owner);
    const scopeExtra =
      ` AND ${inboxScopeWhere(scope, '$2::uuid')}` +
      (owner === 'none'
        ? ' AND r.owner_id IS NULL'
        : owner
          ? ' AND r.owner_id = $3::uuid'
          : '');
    // Holat tablari soni — shu doira (va mas'ul) ichida, qidiruv/kanalsiz.
    const scopeParams = [...params];
    let extra = scopeExtra;
    const q = query.q?.trim();
    if (q) {
      params.push(`%${q.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`);
      const n = params.length;
      extra += ` AND (COALESCE(c.full_name, r.customer_name, '') ILIKE $${n}
        OR COALESCE(r.instagram_username, '') ILIKE $${n}
        OR COALESCE(c.phone_number, r.customer_phone, '') ILIKE $${n})`;
    }
    // Kanal chiplari soni — SHU ko'rinish, mas'ul va qidiruv ichida (kanal
    // filtrisiz): chipdagi son bosilgandan keyingi ro'yxat bilan bir xil.
    const viewChannels = await this.inboxViewChannels(query.view, extra, [
      ...params,
    ]);
    if (query.channel) {
      params.push([...INBOX_CHANNELS[query.channel]]);
      extra += ` AND r.source = ANY($${params.length})`;
    }
    const page = Math.max(1, Math.floor(query.page ?? 1));
    const size = query.limit ?? INBOX_PAGE_SIZE;
    params.push(size + 1, (page - 1) * size);
    const active = query.view === INBOX_ACTIVE;
    const group = inboxGroupSql('x');
    const last = 'x.last_at DESC';
    const order = active
      ? `array_position(ARRAY[${INBOX_GROUPS.map((g) => `'${g}'`).join(', ')}], ${group}),
         CASE WHEN ${group} = 'waiting' THEN x.waiting_since
              WHEN ${group} IN ('due', 'later') THEN x.callback_at END ASC NULLS LAST, ${last}`
      : query.view === 'closed'
        ? 'x.updated_at DESC'
        : query.view === 'due'
          ? 'x.callback_at ASC'
          : `x.waiting_since ASC NULLS LAST, ${last}`;
    const rows: InboxRow[] = await this.repo.query(
      `SELECT x.*, ${active ? group : 'NULL'} AS grp FROM (
       SELECT r.id, r.callback_at, r.updated_at,
              COALESCE(im.sent_at, am.created_at, r.last_missed_call_at, r.created_at) AS last_at,
              ${inboxWaitingSql('r')} AS waiting_since,
              ${inboxAiActiveSql('r', 'co')} AS ai_active,
              im.text AS ig_text, im.direction AS ig_direction, im.by_ai AS ig_by_ai,
              im.sent_at AS ig_at, im.att AS ig_att,
              am.question AS bot_question, am.created_at AS bot_at,
              am.direction AS bot_direction, am.by_ai AS bot_by_ai,
              im.sent_by_id AS ig_by_id, im.by_name AS ig_by_name,
              am.sent_by_id AS bot_by_id, am.by_name AS bot_by_name
         ${INBOX_FROM}
        WHERE r.company_id = $1 AND ($2::uuid IS NULL OR true)
          AND ${inboxListWhere(query.view)}${extra}
       ) x
        ORDER BY ${order}, x.id
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    const hasMore = rows.length > size;
    const pageRows = rows.slice(0, size);
    const ids = pageRows.map((r) => r.id);
    const entities = ids.length
      ? await this.repo.find({
          where: { companyId, id: In(ids) },
          relations: ['customer', 'order', 'handledBy', 'callingBy'],
        })
      : [];
    const byId = new Map(entities.map((e) => [e.id, e]));
    const history = await this.customerHistory(companyId, entities);
    const area = await loadServiceArea(this.repo.manager, companyId);
    const lead = await this.leadContext(entities);
    const clock = await this.replyClock(companyId);
    const items = pageRows
      .filter((row) => byId.has(row.id))
      .map((row) => ({
        ...this.toView(byId.get(row.id)!, history, area, lead),
        inbox: {
          ...inboxExtras(row),
          // Qachongacha javob kerak — rang va «qancha qoldi» shundan.
          ...replyTimes(row.waiting_since, clock),
        },
      }));
    return {
      items,
      hasMore,
      viewChannels,
      counts: await this.inboxCounts(companyId, query.userId, {
        scopeExtra,
        scopeParams,
        role: query.role,
      }),
      slaMinutes: clock.minutes,
    };
  }

  /** Joriy ko'rinishdagi murojaatlar soni kanal bo'yicha va jami. */
  private async inboxViewChannels(
    view: InboxListView,
    extra: string,
    params: unknown[],
  ): Promise<{ total: number } & Record<InboxChannel, number>> {
    const channels = Object.keys(INBOX_CHANNELS) as InboxChannel[];
    const sql = channels
      .map((ch) => {
        const list = INBOX_CHANNELS[ch].map((x) => `'${x}'`).join(', ');
        return `COUNT(*) FILTER (WHERE r.source IN (${list})) AS "ch_${ch}"`;
      })
      .join(', ');
    const [row]: Record<string, string>[] = await this.repo.query(
      `SELECT COUNT(*) AS total, ${sql}
         ${INBOX_FROM}
        WHERE r.company_id = $1 AND ($2::uuid IS NULL OR true)
          AND ${inboxListWhere(view)}${extra}`,
      params,
    );
    return {
      total: Number(row?.total ?? 0),
      ...(Object.fromEntries(
        channels.map((ch) => [ch, Number(row?.[`ch_${ch}`] ?? 0)]),
      ) as Record<InboxChannel, number>),
    };
  }

  /**
   * Sonlar — doira tanlovi (ochiq murojaatlar: meniki, mas'ulsiz, hammasi),
   * TANLANGAN doira ichidagi holatlar (kesishmaydi — yig'indisi doiraning
   * ochiqlari), kanallar (korxonada qaysi kanal bor) va menyu belgisi.
   * Belgi ROLGA qarab: operatorga — o'ziniki (javob kutmoqda + vaqti keldi)
   * va mas'ulsiz javob kutayotganlar; rahbar va menejerga — butun korxona.
   */
  async inboxCounts(
    companyId: string,
    userId: string,
    opts: {
      scopeExtra?: string;
      scopeParams?: unknown[];
      role?: UserRole;
    } = {},
  ) {
    const views = INBOX_VIEWS.filter((v) => v !== 'closed');
    const channels = Object.keys(INBOX_CHANNELS) as InboxChannel[];
    const scopeExtra = opts.scopeExtra ?? '';
    const viewSql = views
      .map(
        (v) =>
          `COUNT(*) FILTER (WHERE ${inboxViewWhere(v, '$2::uuid')}${scopeExtra}) AS "${v}"`,
      )
      .join(', ');
    const scopeSql = INBOX_SCOPES.map(
      (s) =>
        `COUNT(*) FILTER (WHERE r.status = 'pending' AND ${inboxScopeWhere(s, '$2::uuid')}) AS "s_${s}"`,
    ).join(', ');
    const channelSql = channels
      .map((ch) => {
        const list = INBOX_CHANNELS[ch].map((x) => `'${x}'`).join(', ');
        return `COUNT(*) FILTER (WHERE r.status = 'pending' AND r.source IN (${list})) AS "ch_${ch}"`;
      })
      .join(', ');
    const mine = inboxScopeWhere('mine', '$2::uuid');
    const unowned = inboxScopeWhere('unowned', '$2::uuid');
    const waiting = inboxViewWhere('waiting', '$2::uuid');
    const due = inboxViewWhere('due', '$2::uuid');
    const todoSql = `
      COUNT(*) FILTER (WHERE ${waiting}) AS t_all_waiting,
      COUNT(*) FILTER (WHERE ${due}) AS t_all_due,
      COUNT(*) FILTER (WHERE ${waiting} AND ${mine}) AS t_mine_waiting,
      COUNT(*) FILTER (WHERE ${due} AND ${mine}) AS t_mine_due,
      COUNT(*) FILTER (WHERE ${waiting} AND ${unowned}) AS t_unowned_waiting,
      COUNT(*) FILTER (WHERE ${due} AND ${unowned}) AS t_unowned_due`;
    const [row]: Record<string, string>[] = await this.repo.query(
      // Hamma son faqat ochiqlardan: yopilgan murojaatlar uchun og'ir ichki
      // so'rovlar bekorga hisoblanib, sahifa 1 soniyada javob berardi (2026-12-23).
      `SELECT ${viewSql}, ${scopeSql}, ${channelSql}, ${todoSql}
         ${INBOX_FROM}
        WHERE r.company_id = $1 AND r.status = 'pending' AND ($2::uuid IS NULL OR true)`,
      opts.scopeParams ?? [companyId, userId],
    );
    const operatorLike = opts.role === UserRole.OPERATOR;
    const todo: InboxTodo = {
      allWaiting: Number(row?.t_all_waiting ?? 0),
      allDue: Number(row?.t_all_due ?? 0),
      mineWaiting: Number(row?.t_mine_waiting ?? 0),
      mineDue: Number(row?.t_mine_due ?? 0),
      unownedWaiting: Number(row?.t_unowned_waiting ?? 0),
      unownedDue: Number(row?.t_unowned_due ?? 0),
    };
    const need = inboxNeed(todo);
    return {
      views: Object.fromEntries(
        views.map((v) => [v, Number(row?.[v] ?? 0)]),
      ) as Record<Exclude<InboxView, 'closed'>, number>,
      scopes: Object.fromEntries(
        INBOX_SCOPES.map((s) => [s, Number(row?.[`s_${s}`] ?? 0)]),
      ) as Record<InboxScope, number>,
      channels: Object.fromEntries(
        channels.map((ch) => [ch, Number(row?.[`ch_${ch}`] ?? 0)]),
      ) as Record<InboxChannel, number>,
      // «Javob kerak» — menyu, tablar, bosh sahifa va «Umumiy» shu sondan
      // (2026-12-26): ilgari bitta operator 11, 7, 3 va 33 ni ko'rardi.
      todo: need,
      badge: operatorLike ? need.mine + need.unowned : need.all,
      start: inboxStart(operatorLike, todo),
    };
  }

  /** Bo'sh ro'yxat o'rnida — `leadHolders`; hamma ishlovchi rolga ochiq. */
  async inboxHolders() {
    const companyId = this.tenantService.requireCompanyId();
    const rows: OpenLeadRow[] = await this.repo.query(OPEN_LEADS_SQL, [
      companyId,
    ]);
    const { holders, ...rest } = leadHolders(rows);
    const ids = holders
      .map((h) => h.ownerId)
      .filter((id): id is string => !!id);
    const people = ids.length
      ? await this.userRepo.find({
          where: { companyId, id: In(ids) },
          select: ['id', 'fullName', 'avatarUrl'],
        })
      : [];
    return {
      ...rest,
      holders: holders.map((h) => {
        const user = people.find((p) => p.id === h.ownerId);
        return {
          ...h,
          fullName: user?.fullName ?? null,
          avatarUrl: user?.avatarUrl ?? null,
        };
      }),
    };
  }

  /**
   * «Umumiy holat» (rahbar, menejer) — ochiq murojaatlar MAS'UL bo'yicha: nechta
   * ochiq, nechtasi javob kutmoqda (`inboxWaitingSql` — ro'yxat bilan bir
   * qoida), eng uzog'i qachondan, nechta qayta qo'ng'iroq vaqti o'tgan.
   * Murojaati yo'q faol xodimlar ham (nol bilan) — kim bo'shligi ko'rinsin;
   * mas'ulsizlar alohida (`unassigned`). Tartib: eng uzoq kutgani bor xodim.
   */
  async inboxTeam() {
    const companyId = this.tenantService.requireCompanyId();
    const rows: OpenLeadRow[] = await this.repo.query(OPEN_LEADS_SQL, [
      companyId,
    ]);
    const people = await this.assignees();
    const byOwner = new Map<string | null, OpenLeadRow[]>();
    for (const r of rows)
      byOwner.set(r.owner_id, [...(byOwner.get(r.owner_id) ?? []), r]);
    // Ishdan ketgan yoki roli o'zgargan xodimda qolgan murojaatlar ham ko'rinsin.
    const missing = [...byOwner.keys()].filter(
      (id): id is string => !!id && !people.some((p) => p.id === id),
    );
    const others = missing.length
      ? await this.userRepo.find({
          where: { companyId, id: In(missing) },
          select: ['id', 'fullName', 'role', 'avatarUrl', 'lastSeenAt'],
        })
      : [];
    const clock = await this.replyClock(companyId);
    const line = (owner: string | null) =>
      ownerLine(byOwner.get(owner) ?? [], clock);
    const members = [
      ...people,
      ...others.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        avatarUrl: u.avatarUrl ?? null,
        lastSeenAt: u.lastSeenAt ?? null,
      })),
    ]
      .map((p) => ({
        owner: {
          id: p.id,
          fullName: p.fullName,
          role: p.role,
          avatarUrl: p.avatarUrl,
          // Tizimda yo'q odamda turgan mijoz kutaveradi — «Umumiy» shuni aytadi.
          online: isUserOnline(p.lastSeenAt),
          lastSeenAt: p.lastSeenAt,
        },
        ...line(p.id),
      }))
      .sort(
        (a, b) =>
          (a.oldestWaitingSince ?? '9999').localeCompare(
            b.oldestWaitingSince ?? '9999',
          ) ||
          b.open - a.open ||
          (a.owner.fullName ?? '').localeCompare(b.owner.fullName ?? ''),
      );
    return {
      unassigned: line(null),
      members,
      slaMinutes: clock.minutes,
    };
  }

  inboxCountsForTenant(userId: string, role?: UserRole) {
    return this.inboxCounts(this.tenantService.requireCompanyId(), userId, {
      role,
    });
  }

  /** Javob muddati va ish vaqti (`reply-deadline.ts`); 0 — muddat o'chiq. */
  private async replyClock(companyId: string): Promise<ReplyClock> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules', 'customerBotSettings', 'attendanceRules'],
    });
    return replyClockOf(company ?? {});
  }

  /**
   * Telegram botdagi AI suhbati (shu murojaatning chati) — FAQAT o'qish:
   * botdagi oddiy xabarlar saqlanmaydi, Cleanet'dan Telegram'ga javob yo'q.
   */
  async botChat(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const r = await this.repo.findOne({
      where: { id, companyId },
      select: ['id', 'chatId'],
    });
    if (!r) throw new NotFoundException("So'rov topilmadi");
    if (!r.chatId) return [];
    const rows: {
      id: string;
      question: string;
      answer: string | null;
      outcome: string;
      created_at: Date;
    }[] = await this.repo.query(
      `SELECT id, question, answer, outcome, created_at
         FROM customer_bot_ai_messages
        WHERE company_id = $1 AND chat_id = $2
        ORDER BY created_at ASC LIMIT 200`,
      [companyId, r.chatId],
    );
    return rows.map((m) => ({
      id: m.id,
      question: m.question,
      answer: m.outcome === 'answered' ? m.answer : null,
      outcome: m.outcome,
      at: new Date(m.created_at).toISOString(),
    }));
  }

  // ─── Bitta odam — bitta murojaat ─────────────────────────────────

  /**
   * Shu odamning BOSHQA ochiq murojaatlari. Odatda bo'lmaydi: Telegram va
   * Instagram yangi xabarni odamning ochiq murojaatiga qo'shadi. Ikkitasi
   * raqam KEYIN bog'langanda qoladi (Instagram'da yozgan odam raqamini
   * aytdi, uning Telegram murojaati ham bor) — operator birlashtiradi.
   */
  async duplicates(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const r = await this.repo.findOne({
      where: { id, companyId },
      select: ['id', 'customerId', 'status'],
    });
    if (!r || r.status !== 'pending' || !r.customerId) return [];
    const rows = await this.repo.find({
      where: {
        companyId,
        customerId: r.customerId,
        status: 'pending',
        id: Not(id),
      },
      order: { createdAt: 'ASC' },
      take: 5,
    });
    return rows.map((x) => ({
      id: x.id,
      source: x.source,
      createdAt: x.createdAt,
      hasInstagram: !!x.instagramSenderId,
      hasTelegram: !!x.chatId,
    }));
  }

  /**
   * Boshqa murojaatni SHU murojaatga qo'shish: yozishmalar (Instagram,
   * Telegram), izohlar, eslatmalar va qo'ng'iroqlar ko'chadi, bo'sh maydonlar
   * (manzil, xizmat, mas'ul…) to'ldiriladi, ikkinchisi `merged` bo'lib
   * yopiladi. Faqat bitta odamning ikki OCHIQ murojaati; ikkalasida ikki xil
   * Telegram chat yoki Instagram akkaunt bo'lsa — rad (bittasi yozishmasiz
   * qolib, keyingi xabari yangi murojaat ochardi).
   */
  async merge(id: string, otherId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.repo.manager.transaction((m) =>
      mergeLeads(m, { companyId, id, otherId, userId: user.userId }),
    );
    return this.findOne(id);
  }

  // ─── Avtomatik taqsimlash ────────────────────────────────────────

  /**
   * «Murojaatlarni tizim taqsimlaydi» yoqilgan korxonalarda (har daqiqa):
   * odam kerak bo'lgan (javob kutayotgan yoki qayta qo'ng'iroq vaqti kelgan),
   * mas'ulsiz murojaat hozir ishda turgan operatorga — ochiq murojaati eng
   * kamiga (teng bo'lsa — eng uzoq vaqt murojaat olmaganiga) beriladi va
   * unga xabar ketadi. AI gaplashayotgan suhbat BERILMAYDI (odam kerak emas).
   * «Ishda» — oxirgi `LEAD_ONLINE_MINUTES` daqiqada tizimda bo'lgan.
   * Hech kim ishda bo'lmasa murojaat navbatda qoladi (javob muddati
   * ogohlantirishi o'z ishini qiladi). Berish ATOMAR (`owner_id IS NULL`) —
   * operator shu paytda o'zi «Olish» ni bossa, uniki qoladi.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async autoAssignTick(): Promise<void> {
    try {
      const companies: { id: string }[] = await this.repo.query(
        `SELECT id FROM companies WHERE is_active = true AND lead_auto_assign = true`,
      );
      // Avval qaytgan mijoz o'z operatoriga, qolgani yuklama bo'yicha.
      await this.returnToPreviousOwner();
      for (const c of companies) await this.autoAssign(c.id);
    } catch (err) {
      this.logger.error('Murojaatlarni taqsimlab bo‘lmadi', err as Error);
    }
  }

  /** Bir odamning ochiq murojaatlari bittaga (`joinKnownPeople`). */
  @Cron(CronExpression.EVERY_MINUTE)
  async joinPeopleTick(): Promise<void> {
    try {
      await joinKnownPeople(this.repo.manager);
    } catch (err) {
      this.logger.error('Murojaatlarni birlashtirib bo‘lmadi', err as Error);
    }
    try {
      await creditAdPeople(this.repo.manager);
    } catch (err) {
      this.logger.error('Odamlar reklamaga yozilmadi', err as Error);
    }
  }

  /**
   * Yopilgan murojaatdan keyin YANA yozgan mijoz — oldin gaplashgan
   * operatoriga (`PREVIOUS_OWNER_DAYS` kun ichida), agar u hozir ishda bo'lsa.
   * Avtomatik taqsimlash sozlamasiga bog'liq emas: bu yangi ish berish emas,
   * suhbatni davom ettirish. AI gaplashayotgani berilmaydi (odam kerak emas).
   * Har murojaatga BIR marta: operator «Bo'shatish» ni bossa qaytib kelmaydi.
   */
  async returnToPreviousOwner(): Promise<number> {
    const rows: { id: string; company_id: string; prev_id: string }[] =
      await this.repo.query(
        `SELECT r.id, r.company_id, u.id AS prev_id
           ${INBOX_FROM}
           JOIN LATERAL (
             SELECT COALESCE(p.owner_id, p.handled_by_id) AS user_id
               FROM customer_order_requests p
              WHERE p.company_id = r.company_id AND p.id <> r.id
                AND p.status NOT IN ('pending', 'merged', 'fake')
                AND p.handled_at > now() - make_interval(days => $1)
                AND (p.customer_id = r.customer_id
                     OR p.chat_id = r.chat_id
                     OR p.instagram_sender_id = r.instagram_sender_id)
              ORDER BY p.handled_at DESC LIMIT 1
           ) prev ON true
           JOIN users u ON u.id = prev.user_id AND u.company_id = r.company_id
            AND u.is_active = true AND u.role = 'operator'
            AND u.last_seen_at > now() - make_interval(mins => $2)
          WHERE r.status = 'pending' AND r.owner_id IS NULL
            AND NOT r.customer_match_check
            AND NOT ${inboxAiActiveSql('r', 'co')}
            AND ${inboxWaitingSql('r')} IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM notification_reminders n
                             WHERE n.company_id = r.company_id
                               AND n.reminder_key = 'reqPrevOwner:' || r.id)
          LIMIT 100`,
        [PREVIOUS_OWNER_DAYS, LEAD_ONLINE_MINUTES],
      );
    let given = 0;
    for (const row of rows) {
      if (!(await this.claim(row.company_id, `reqPrevOwner:${row.id}`)))
        continue;
      if (!(await this.claimIfFree(row.company_id, row.id, row.prev_id)))
        continue;
      given += 1;
      await this.notifyAssigned(row.company_id, row.id, row.prev_id);
    }
    return given;
  }

  async autoAssign(companyId: string): Promise<number> {
    const operators: {
      id: string;
      open: string;
      last_owner_at: Date | null;
    }[] = await this.repo.query(
      `SELECT u.id,
                (SELECT COUNT(*) FROM customer_order_requests q
                  WHERE q.company_id = $1 AND q.owner_id = u.id AND q.status = 'pending') AS open,
                (SELECT MAX(q.owner_at) FROM customer_order_requests q
                  WHERE q.company_id = $1 AND q.owner_id = u.id) AS last_owner_at
           FROM users u
          WHERE u.company_id = $1 AND u.role = 'operator' AND u.is_active = true
            AND u.last_seen_at > now() - ($2 || ' minutes')::interval`,
      [companyId, String(LEAD_ONLINE_MINUTES)],
    );
    if (!operators.length) return 0;
    const load = operators.map((o) => ({
      id: o.id,
      open: Number(o.open) || 0,
      last: o.last_owner_at ? new Date(o.last_owner_at).getTime() : 0,
    }));
    const queue: { id: string }[] = await this.repo.query(
      `SELECT r.id FROM ${INBOX_FROM.replace(/^FROM /, '')}
        WHERE r.company_id = $1 AND r.status = 'pending' AND r.owner_id IS NULL
          AND NOT ${inboxAiActiveSql('r', 'co')}
          AND (${inboxWaitingSql('r')} IS NOT NULL
               OR (r.callback_at IS NOT NULL AND r.callback_at <= now()))
        ORDER BY ${inboxWaitingSql('r')} ASC NULLS LAST, r.callback_at ASC NULLS LAST
        LIMIT 50`,
      [companyId],
    );
    let assigned = 0;
    for (const row of queue) {
      load.sort((a, b) => a.open - b.open || a.last - b.last);
      const pick = load[0];
      const now = new Date();
      const res = await this.repo
        .createQueryBuilder()
        .update(CustomerOrderRequest)
        .set({ ownerId: pick.id, ownerAt: now })
        .where('id = :id AND owner_id IS NULL', { id: row.id })
        .execute();
      if (!res.affected) continue;
      pick.open += 1;
      pick.last = now.getTime();
      assigned += 1;
      await this.notifyAssigned(companyId, row.id, pick.id);
    }
    return assigned;
  }

  private async notifyAssigned(
    companyId: string,
    requestId: string,
    userId: string,
  ) {
    const r = await this.repo.findOne({
      where: { id: requestId, companyId },
      relations: ['customer'],
    });
    if (!r) return;
    const customer =
      r.customer?.fullName ?? r.customerName ?? r.instagramUsername ?? null;
    const phone = r.customer?.phoneNumber ?? r.customerPhone ?? null;
    try {
      await this.notifications.deliver(
        companyId,
        [
          {
            recipientId: userId,
            category: NotificationCategory.TASK,
            type: 'order_request_assigned',
            title: 'Sizga murojaat berildi',
            body: [
              customer ? `Mijoz: ${customer}` : null,
              phone ? `Tel: ${phone}` : null,
            ]
              .filter(Boolean)
              .join(' · '),
            data: {
              msg: 'order_request_assigned',
              requestId,
              url: `/order-requests?scope=mine&id=${requestId}`,
              ...(customer ? { customer } : {}),
              ...(phone ? { phone } : {}),
            },
          },
        ],
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(`Taqsimlash xabari ketmadi: ${String(err)}`);
    }
  }

  /**
   * Murojaat boshqaga o'tdi yoki navbatga qaytdi — OLDINGI mas'ulga (egasi,
   * 2026-12-27): ilgari mijozi ro'yxatidan sababsiz yo'qolib qolardi. O'zi bergan
   * bo'lsa aytilmaydi. Bir yo'la ko'p murojaat o'tsa telefonga faqat birinchisi
   * boradi, qolgani qo'ng'iroqchada.
   */
  private async notifyTaken(
    companyId: string,
    requestId: string,
    previousId: string | null,
    actor: AuthUser,
    nextId: string | null,
  ): Promise<void> {
    if (!previousId || previousId === actor.userId || previousId === nextId)
      return;
    try {
      const people = await this.userRepo.find({
        where: {
          companyId,
          id: In([previousId, actor.userId, nextId ?? previousId]),
        },
        select: ['id', 'fullName', 'isActive'],
      });
      const person = (id: string | null) => people.find((p) => p.id === id);
      if (!person(previousId)?.isActive) return;
      const r = await this.repo.findOne({
        where: { id: requestId, companyId },
        relations: ['customer'],
      });
      if (!r) return;
      const customer =
        (r.customer?.nameUnknown ? null : r.customer?.fullName) ??
        r.customerName ??
        r.instagramUsername ??
        r.customer?.phoneNumber ??
        r.customerPhone ??
        'Telegram mehmoni';
      const assignee = person(nextId)?.fullName ?? null;
      const by =
        nextId === actor.userId ? null : person(actor.userId)?.fullName;
      const bucket = Math.floor(Date.now() / (10 * 60_000));
      const first = await this.claim(
        companyId,
        `leadTaken:${previousId}:${bucket}`,
      );
      await this.notifications.deliver(
        companyId,
        [
          {
            recipientId: previousId,
            category: NotificationCategory.TASK,
            type: 'order_request_taken',
            ...(first ? {} : { quiet: true }),
            title: assignee
              ? `${customer}: murojaat boshqa xodimga o'tdi`
              : `${customer}: murojaat navbatga qaytarildi`,
            body: [
              assignee ? `Endi mas'ul: ${assignee}` : null,
              by ? `Kim o'tkazdi: ${by}` : null,
            ]
              .filter(Boolean)
              .join(' · '),
            data: {
              msg: assignee ? 'order_request_taken' : 'order_request_released',
              requestId,
              url: `/order-requests?scope=all&id=${requestId}`,
              customer,
              ...(assignee ? { assignee } : {}),
              ...(by ? { by } : {}),
            },
          },
        ],
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(`Oldingi mas'ulga xabar ketmadi: ${String(err)}`);
    }
  }

  // ─── Eslatmalar (vazifa) ─────────────────────────────────────────

  /**
   * Murojaatdagi ochiq eslatmalar — kim qo'ygani bilan. Eslatma xabari faqat
   * qo'ygan odamga boradi (`AssistantReminderService`, har daqiqa), lekin
   * murojaatda hamma ko'radi: kim nimani va'da qilgani bilinsin.
   */
  async reminders(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const rows: {
      id: string;
      text: string;
      due_at: Date;
      user_id: string;
      author: string | null;
    }[] = await this.repo.query(
      `SELECT r.id, r.text, r.due_at, r.user_id, u.full_name AS author
           FROM assistant_reminders r LEFT JOIN users u ON u.id = r.user_id
          WHERE r.company_id = $1 AND r.request_id = $2 AND r.sent_at IS NULL
          ORDER BY r.due_at ASC LIMIT 20`,
      [companyId, id],
    );
    return rows.map((r) => ({
      id: r.id,
      text: r.text,
      dueAt: new Date(r.due_at).toISOString(),
      author: { id: r.user_id, fullName: r.author ?? '' },
    }));
  }

  async addReminder(
    id: string,
    input: { text: string; dueAt: string },
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const text = input.text?.trim() ?? '';
    if (!text) throw new BadRequestException('Eslatma matnini yozing');
    const dueAt = new Date(input.dueAt);
    if (Number.isNaN(dueAt.getTime()))
      throw new BadRequestException('Vaqt noto‘g‘ri');
    if (dueAt.getTime() < Date.now() + 60_000) {
      throw new BadRequestException(
        'Vaqt o‘tib ketgan — keyingi vaqtni tanlang',
      );
    }
    if (dueAt.getTime() > Date.now() + REMINDER_MAX_DAYS * 86_400_000) {
      throw new BadRequestException(
        `Eslatma ${REMINDER_MAX_DAYS} kungacha qo‘yiladi`,
      );
    }
    const exists = await this.repo.count({ where: { id, companyId } });
    if (!exists) throw new NotFoundException("So'rov topilmadi");
    await this.repo.query(
      `INSERT INTO assistant_reminders (company_id, user_id, text, due_at, request_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [companyId, user.userId, text.slice(0, 300), dueAt, id],
    );
    return this.reminders(id);
  }

  /** Eslatmani olib tashlash — faqat o'zi qo'yganini (rahbar — har kimnikini). */
  async cancelReminder(id: string, reminderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const own = user.role === UserRole.COMPANY_ADMIN ? '' : 'AND user_id = $4';
    await this.repo.query(
      `DELETE FROM assistant_reminders
        WHERE company_id = $1 AND request_id = $2 AND id = $3 AND sent_at IS NULL ${own}`,
      own
        ? [companyId, id, reminderId, user.userId]
        : [companyId, id, reminderId],
    );
    return this.reminders(id);
  }

  async counts(): Promise<{ open: number; closed: number; due: number }> {
    const companyId = this.tenantService.requireCompanyId();
    const [open, closed, future] = await Promise.all([
      this.repo.count({ where: { companyId, status: 'pending' } }),
      this.repo.count({ where: { companyId, status: In(CLOSED) } }),
      this.repo.count({
        where: {
          companyId,
          status: 'pending',
          callbackAt: MoreThan(new Date()),
        },
      }),
    ]);
    // Badge «hozir qilinadigan» ishni sanaydi: kelajakdagi qayta qo'ng'iroq
    // hali ish emas, u badge'ni bekorga qizil qilib turardi.
    return { open, closed, due: open - future };
  }

  // ─── Amallar ─────────────────────────────────────────────────────────

  /**
   * Operator «Qo'ng'iroq qilish» ni bosdi — boshqalar kartada «X hozir
   * qo'ng'iroq qilyapti» ni ko'radi. To'SIQ EMAS: ikkinchi operator ham
   * bosa oladi (masalan birinchisi ketib qolgan), belgi unga o'tadi.
   */
  async markCalling(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const res = await this.repo.update(
      { id, companyId, status: 'pending' },
      { callingById: user.userId, callingAt: new Date() },
    );
    if (!res.affected) throw this.notOpen();
    // Qo'ng'iroq qilgan — leadni olgan (mas'ulsiz bo'lsa).
    await this.claimIfFree(companyId, id, user.userId);
    return { ok: true };
  }

  /** Mas'ul bo'lmasa — shu xodim mas'ul bo'ladi (atomar, birinchisi yutadi). */
  async claimIfFree(
    companyId: string,
    id: string,
    userId: string,
  ): Promise<boolean> {
    const res = await this.repo
      .createQueryBuilder()
      .update(CustomerOrderRequest)
      .set({ ownerId: userId, ownerAt: () => 'now()' })
      .where('id = :id AND company_id = :companyId AND owner_id IS NULL', {
        id,
        companyId,
      })
      .execute();
    return !!res.affected;
  }

  /**
   * Navbatdan «Olish». Boshqa operator olgan bo'lsa — rad (rahbar va menejer
   * qayta biriktira oladi: `force`).
   */
  async claimLead(id: string, user: AuthUser, force = false) {
    const companyId = this.tenantService.requireCompanyId();
    const request = await this.repo.findOne({
      where: { id, companyId, status: 'pending' },
      select: ['id', 'ownerId'],
    });
    if (!request) throw this.notOpen();
    if (request.ownerId && request.ownerId !== user.userId && !force) {
      throw new BadRequestException('Bu leadni boshqa operator olgan');
    }
    await this.repo.update(
      { id, companyId },
      { ownerId: user.userId, ownerAt: new Date() },
    );
    await this.notifyTaken(companyId, id, request.ownerId, user, user.userId);
    return this.findOne(id);
  }

  /**
   * Boshqa xodimga berish (2026-11-20, 3-bosqich — smena oxiri, ta'til):
   * operator faqat O'Z yoki mas'ulsiz murojaatni beradi, rahbar va menejer —
   * istalganini. Oluvchi — shu korxonaning faol operatori, menejeri yoki
   * rahbari; unga «Sizga murojaat berildi» xabari boradi.
   */
  async assignLead(
    id: string,
    toUserId: string,
    user: AuthUser,
    canAny: boolean,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const request = await this.repo.findOne({
      where: { id, companyId, status: 'pending' },
      select: ['id', 'ownerId'],
    });
    if (!request) throw this.notOpen();
    if (!canAny && request.ownerId && request.ownerId !== user.userId) {
      throw new BadRequestException('Bu murojaat boshqa xodimda');
    }
    const target = await this.userRepo.findOne({
      where: { id: toUserId, companyId, isActive: true },
      select: ['id', 'role'],
    });
    if (
      !target ||
      ![UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN].includes(
        target.role,
      )
    ) {
      throw new BadRequestException('Bu xodimga murojaat berib bo‘lmaydi');
    }
    await this.repo.update(
      { id, companyId },
      { ownerId: target.id, ownerAt: new Date() },
    );
    if (target.id !== user.userId)
      await this.notifyAssigned(companyId, id, target.id);
    await this.notifyTaken(companyId, id, request.ownerId, user, target.id);
    return this.findOne(id);
  }

  /** Murojaat berish mumkin bo'lgan xodimlar (operator, menejer, rahbar). */
  async assignees() {
    const companyId = this.tenantService.requireCompanyId();
    const users = await this.userRepo.find({
      where: {
        companyId,
        isActive: true,
        role: In([UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN]),
      },
      select: ['id', 'fullName', 'role', 'avatarUrl', 'lastSeenAt'],
      order: { fullName: 'ASC' },
    });
    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      role: u.role,
      avatarUrl: u.avatarUrl ?? null,
      online: isUserOnline(u.lastSeenAt),
      lastSeenAt: u.lastSeenAt ?? null,
    }));
  }

  /** Bo'shatish — navbatga qaytadi (o'z leadi yoki rahbar/menejer). */
  async releaseLead(id: string, user: AuthUser, canAny: boolean) {
    const companyId = this.tenantService.requireCompanyId();
    const before = await this.repo.findOne({
      where: { id, companyId, status: 'pending' },
      select: ['id', 'ownerId'],
    });
    const res = await this.repo.update(
      canAny
        ? { id, companyId, status: 'pending' }
        : { id, companyId, status: 'pending', ownerId: user.userId },
      { ownerId: null, ownerAt: null },
    );
    if (!res.affected) throw this.notOpen();
    await this.notifyTaken(companyId, id, before?.ownerId ?? null, user, null);
    return this.findOne(id);
  }

  /**
   * «Bazadagi mijoz — shu odammi?» Ha — belgi olinadi. Yo'q — bog'lanish va
   * raqam olinadi (operator to'g'ri raqamni so'raydi yoki AI qayta so'raydi).
   */
  async confirmMatch(id: string, confirm: boolean, userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    await this.repo.manager.transaction(async (m) => {
      const request = await m.findOne(CustomerOrderRequest, {
        where: { id, companyId, status: 'pending' },
        select: ['id', 'customerPhone'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!request) throw this.notOpen();
      await m.update(
        CustomerOrderRequest,
        { id },
        confirm
          ? { customerMatchCheck: false }
          : {
              customerMatchCheck: false,
              customerId: null,
              customerPhone: null,
              newCustomer: false,
            },
      );
      // Raqam murojaatda qolsa, u karta egasining buyurtmasi bilan yopilib
      // ketardi (raqam bo'yicha bog'lanadi); jim o'chsa — operator mijoz
      // yozgan raqamni yo'qotardi. Shuning uchun — ichki izohda.
      if (!confirm && request.customerPhone) {
        await m.query(
          `INSERT INTO order_request_notes (company_id, request_id, author_id, text)
           VALUES ($1, $2, $3, $4)`,
          [
            companyId,
            id,
            userId,
            `Mijoz yozgan raqam: ${request.customerPhone}. Bu raqamdagi karta boshqa odamniki deb belgilandi`,
          ],
        );
      }
      // Odam aniq bo'ldi: boshqa kanaldagi ochiq murojaati shu yerga keladi.
      // Ilgari «Ha» faqat belgini olardi va bitta mijozga ikki operator yozardi.
      if (confirm) await joinPersonLeads(m, { companyId, keepId: id, userId });
    });
    return this.findOne(id);
  }

  /**
   * MIJOZ sozlamadagi kun (standart 3) jim qolgan ochiq lead — jimgina yopiladi (`unreachable`, sababi
   * `silent`). Harakat: murojaat o'zgargani va ikkala kanaldagi oxirgi xabar.
   * Kelajakdagi qayta qo'ng'iroq vaqti bor yoki mijoz BIZDAN kutayotgan lead
   * yopilmaydi — uni operatorga eslatamiz (`owedReminders`).
   */
  @Cron(CronExpression.EVERY_HOUR)
  async autoCloseStale(): Promise<number> {
    // Postgres'da TypeORM UPDATE … RETURNING natijasi `[qatorlar, soni]`.
    const res: [{ id: string }[], number] | { id: string }[] =
      await this.repo.query(
        `UPDATE customer_order_requests r
          SET status = 'unreachable',
              reject_reason = ${leadSilentDaysSql('co')} || ' kun jim, avtomatik yopildi',
              -- «Jim qoldi» faqat YOZISHMADA: qo'ng'iroq ko'tarilmagan yoki
              -- natijasi yozilmagan bo'lsa — «bog'lanib bo'lmadi».
              decline_reason = CASE WHEN r.attempts = 0 AND (
                  EXISTS (SELECT 1 FROM instagram_messages im WHERE im.request_id = r.id)
                  OR EXISTS (SELECT 1 FROM telegram_chat_messages tm WHERE tm.request_id = r.id))
                THEN $1 ELSE r.decline_reason END,
              calling_by_id = NULL, calling_at = NULL,
              updated_at = now()
         FROM companies co
        WHERE co.id = r.company_id AND r.status = 'pending'
          AND (r.callback_at IS NULL OR r.callback_at < now())
          AND ${leadLastTouchSql('r')} < now() - make_interval(days => ${leadSilentDaysSql('co')})
          AND ${leadOwedSql('r')} IS NULL
          AND NOT ${callbackOwedSql('r')}
        RETURNING r.id, r.company_id, r.owner_id, ${leadSilentDaysSql('co')} AS days,
                  COALESCE((SELECT c.full_name FROM customers c
                             WHERE c.id = r.customer_id AND NOT c.name_unknown),
                           r.customer_name, r.instagram_username, r.customer_phone) AS name`,
        [SILENT_REASON],
      );
    const rows = Array.isArray(res[0])
      ? (res[0] as SilentRow[])
      : (res as SilentRow[]);
    if (rows.length)
      this.logger.log(`Lead: ${rows.length} ta eski murojaat yopildi`);
    await this.notifySilentClosed(rows);
    return rows.length;
  }

  /**
   * Mas'ulga: mijozi jim qolib, murojaat o'zi yopildi. Odamga bitta xabar va
   * jim — bu yurish kechasi ham ishlaydi, hozir qiladigan ish esa yo'q.
   */
  private async notifySilentClosed(rows: SilentRow[]): Promise<void> {
    const byOwner = new Map<string, SilentRow[]>();
    for (const r of rows)
      if (r.owner_id)
        byOwner.set(r.owner_id, [...(byOwner.get(r.owner_id) ?? []), r]);
    if (!byOwner.size) return;
    const active = await this.userRepo.find({
      where: { id: In([...byOwner.keys()]), isActive: true },
      select: ['id'],
    });
    for (const { id: recipientId } of active) {
      const items = byOwner.get(recipientId)!;
      const one = items.length === 1 ? items[0] : null;
      const names = items
        .slice(0, 3)
        .map((r) => r.name || 'Telegram mehmoni')
        .join(', ');
      const days = Number(items[0].days);
      try {
        await this.notifications.deliver(
          items[0].company_id,
          [
            {
              recipientId,
              category: NotificationCategory.TASK,
              type: 'order_request_silent',
              quiet: true,
              title: one
                ? `${names} javob bermadi, murojaat yopildi`
                : `${items.length} ta mijoz javob bermadi, murojaatlar yopildi`,
              body: one
                ? `${days} kun jim turdi`
                : `Kimlar: ${names} · ${days} kun jim turdi`,
              data: {
                msg: one ? 'order_request_silent' : 'order_request_silent_many',
                url: one
                  ? `/order-requests?scope=all&view=closed&id=${one.id}`
                  : '/order-requests?scope=mine&view=closed',
                count: items.length,
                days,
                ...(one ? { customer: names } : { names }),
              },
            },
          ],
          [],
          null,
        );
      } catch (err) {
        this.logger.warn(`Jim qolgan murojaat xabari: ${String(err)}`);
      }
    }
  }

  /**
   * Oyna natijasiz yopildi — belgini olib tashlaydi. Aks holda boshqa
   * operatorlar 10 daqiqa davomida «X hozir qo'ng'iroq qilyapti» ni ko'rib,
   * aslida hech kim gaplashmayotgan mijozni kutib turardi. Faqat O'Z
   * belgisi: boshqaning belgisini bekorga o'chirib yubormasin.
   */
  async releaseCalling(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.repo.update(
      { id, companyId, status: 'pending', callingById: user.userId },
      { callingById: null, callingAt: null },
    );
    return { ok: true };
  }

  async outcome(id: string, dto: OrderRequestOutcomeDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const request = await this.repo.findOne({
      where: { id, companyId, status: 'pending' },
    });
    if (!request) throw this.notOpen();
    await this.claimIfFree(companyId, id, user.userId);
    const actor = await this.userRepo.findOne({
      where: { id: user.userId },
      select: ['id', 'fullName'],
    });
    const now = new Date();
    const base = {
      callingById: null,
      callingAt: null,
      handledById: user.userId,
      handledAt: now,
    };
    const note = dto.note?.trim() || null;
    await this.adoptName(request, dto.customerName);
    // Odam bilan GAPLASHILGAN natijalar javob tezligini belgilaydi (faqat
    // birinchisi). Javob bermagan urinish va «soxta» — gaplashish emas.
    const spoke = request.firstContactAt
      ? {}
      : { firstContactAt: now, firstContactById: user.userId };

    switch (dto.result) {
      case 'no_answer': {
        const attempts = request.attempts + 1;
        const log: OrderRequestAttempt[] = [
          ...(request.attemptLog ?? []),
          {
            at: now.toISOString(),
            byId: user.userId,
            byName: actor?.fullName ?? null,
            result: 'no_answer',
          },
        ];
        const final = attempts >= (await this.callAttempts(companyId));
        await this.repo.update(
          { id, status: 'pending' },
          {
            ...base,
            attempts,
            attemptLog: log,
            callbackAt: null,
            ...(final ? { status: 'unreachable' as const } : {}),
          },
        );
        await this.tellCustomer(request, final ? 'unreachable' : 'no_answer');
        return {
          ok: true,
          status: final ? 'unreachable' : 'pending',
          attempts,
        };
      }
      case 'callback': {
        const at = dto.callbackAt ? new Date(dto.callbackAt) : null;
        if (
          !at ||
          Number.isNaN(at.getTime()) ||
          at.getTime() < now.getTime() - 60_000
        ) {
          throw new BadRequestException(
            "Qayta qo'ng'iroq vaqti kelajakda bo'lishi kerak",
          );
        }
        const log: OrderRequestAttempt[] = [
          ...(request.attemptLog ?? []),
          {
            at: now.toISOString(),
            byId: user.userId,
            byName: actor?.fullName ?? null,
            result: 'callback',
            callbackAt: at.toISOString(),
          },
        ];
        await this.repo.update(
          { id, status: 'pending' },
          {
            ...base,
            ...spoke,
            callbackAt: at,
            attemptLog: log,
            deferReason: dto.deferReason ?? null,
            ...(note ? { rejectReason: note } : {}),
          },
        );
        return { ok: true, status: 'pending' };
      }
      case 'declined': {
        if (!dto.declineReason) {
          throw new BadRequestException('Voz kechish sababini tanlang');
        }
        await this.checkDeclineReason(companyId, dto.declineReason);
        await this.repo.update(
          { id, status: 'pending' },
          {
            ...base,
            ...spoke,
            status: 'declined',
            declineReason: dto.declineReason as OrderRequestDeclineReason,
            rejectReason: note,
          },
        );
        await this.tellCustomer(request, 'declined');
        return { ok: true, status: 'declined' };
      }
      case 'not_order': {
        // Gaplashildi, lekin buyurtma so'ralmagan (mavjud buyurtmasi haqida
        // so'radi, xato raqam). Mijozga hech narsa yozilmaydi — u bilan
        // allaqachon gaplashilgan.
        await this.repo.update(
          { id, status: 'pending' },
          { ...base, ...spoke, status: 'not_order', rejectReason: note },
        );
        return { ok: true, status: 'not_order' };
      }
      case 'fake': {
        const blockedUntil = new Date(
          now.getTime() + ORDER_REQUEST_BLOCK_DAYS * 24 * 60 * 60_000,
        );
        await this.repo.update(
          { id, status: 'pending' },
          {
            ...base,
            status: 'fake',
            rejectReason: note,
            blockedUntil: request.chatId ? blockedUntil : null,
          },
        );
        await this.cleanupFakeCustomer(request);
        // Mijozga hech narsa yozilmaydi: soxta yozuvchiga javob bermaymiz.
        return { ok: true, status: 'fake' };
      }
      default:
        throw new BadRequestException("Noma'lum natija");
    }
  }

  /**
   * Gaplashib bilingan ism — faqat ismsiz odamga (`name_unknown`). Shunda
   * «Keyinroq» yoki «Voz kechdi» bilan qolgan qiziqqan odam ham keyin
   * ismi bilan topiladi.
   */
  private async adoptName(
    request: CustomerOrderRequest,
    raw: string | undefined,
  ) {
    const name = raw?.trim().slice(0, 255);
    if (!name || !request.customerId) return;
    const res = await this.customerRepo.update(
      {
        id: request.customerId,
        companyId: request.companyId,
        nameUnknown: true,
      },
      { fullName: name, nameUnknown: false },
    );
    if (res.affected) {
      await this.repo.update({ id: request.id }, { customerName: name });
    }
  }

  /**
   * Telefonsiz murojaatga (Instagram) raqam yozish: odam bazada raqami bilan
   * topiladi yoki yaratiladi va murojaatga bog'lanadi. Shundan keyin oddiy
   * oqim ishlaydi — «Kelishildi» → buyurtma, `convertForOrder` uni topadi.
   */
  async attachPhone(
    id: string,
    rawPhone: string,
    userId: string | null = null,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    await this.attachPhoneFor(companyId, id, rawPhone);
    // Raqamni operator o'zi yozdi — odam aniq, tasdiq so'ralmaydi.
    await this.repo.manager.transaction((m) =>
      joinPersonLeads(m, { companyId, keepId: id, userId }),
    );
    return this.findOne(id);
  }

  /**
   * Tenant kontekstisiz yo'l — Instagram AI agenti mijoz xabaridan raqamni
   * topganda (webhook fonida). Qoida operator yozgani bilan BIR XIL.
   */
  async attachPhoneFor(
    companyId: string,
    id: string,
    rawPhone: string,
    /**
     * Raqamni AI (mijoz xabaridan) topdi — bazadagi MAVJUD odamga mos kelsa,
     * operator «Shu odammi?» ni tasdiqlaguncha belgi turadi.
     */
    opts: { checkMatch?: boolean } = {},
  ): Promise<{ customerId: string }> {
    const phone = normalizeUzPhone(rawPhone ?? '');
    if (!phone) throw new BadRequestException('Telefon raqam noto‘g‘ri');
    const request = await this.repo.findOne({
      where: { id, companyId, status: 'pending' },
    });
    if (!request) throw this.notOpen();
    const key = phoneMatchKey(phone);
    let customer = await this.customerRepo
      .createQueryBuilder('c')
      .where('c.companyId = :companyId', { companyId })
      .andWhere(
        new Brackets((w) => {
          w.where(
            "RIGHT(regexp_replace(c.phone_number, '\\D', '', 'g'), 9) = :key",
            { key },
          ).orWhere(
            "RIGHT(regexp_replace(COALESCE(c.phone_number2, ''), '\\D', '', 'g'), 9) = :key",
            { key },
          );
        }),
      )
      .getOne();
    let created = false;
    const matchedExisting = !!customer && customer.id !== request.customerId;
    // Mijoz raqamini TUZATDI (xato yozgan edi): shu murojaat yaratgan, hali
    // buyurtmasiz odamning raqami almashtiriladi — ikkinchi odam ochilmaydi.
    if (!customer && request.customerId && request.newCustomer) {
      const orders = await this.orderRepo.count({
        where: { companyId, customerId: request.customerId },
      });
      if (!orders) {
        // Reklama roziligi RAQAMGA tegishli: raqam almashsa tozalanadi
        // (`customers.service` → asosiy raqam o'zgarishi bilan bir qoida).
        await this.customerRepo.update(
          { id: request.customerId, companyId },
          { phoneNumber: phone, ...PROMO_SMS_CONSENT_CLEARED },
        );
        customer = await this.customerRepo.findOne({
          where: { id: request.customerId, companyId },
        });
        created = !!customer;
      }
    }
    if (!customer) {
      const name =
        request.customerName?.trim() ||
        (request.instagramUsername ? `@${request.instagramUsername}` : null);
      customer = await this.customerRepo.save(
        this.customerRepo.create({
          companyId,
          fullName: name || phone,
          nameUnknown: !request.customerName?.trim(),
          phoneNumber: phone,
          source:
            request.source === 'instagram'
              ? CustomerSource.INSTAGRAM
              : CustomerSource.PHONE,
          sourceNote: request.instagramUsername
            ? `@${request.instagramUsername}`
            : null,
          campaignId: request.campaignId,
        }),
      );
      created = true;
    }
    await this.repo.update(
      { id: request.id },
      {
        customerId: customer.id,
        customerPhone: customer.phoneNumber,
        customerName: customer.nameUnknown
          ? request.customerName
          : customer.fullName,
        newCustomer: created,
        customerMatchCheck: !!opts.checkMatch && matchedExisting,
      },
    );
    return { customerId: customer.id };
  }

  /** To'siqni olib tashlash — rahbar (xato «soxta» deb belgilangan bo'lsa). */
  async unblock(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const res = await this.repo.update(
      { id, companyId, status: 'fake' },
      { blockedUntil: null },
    );
    if (!res.affected) throw new NotFoundException("So'rov topilmadi");
    return { ok: true };
  }

  /** Shu chat shu korxonada botdan buyurtma bera oladimi (soxta so'rov to'sig'i). */
  async isChatBlocked(companyId: string, chatId: string): Promise<boolean> {
    const n = await this.repo.count({
      where: { companyId, chatId, blockedUntil: MoreThan(new Date()) },
    });
    return n > 0;
  }

  /**
   * Mijozga buyurtma ochilganda uning eng eski ochiq so'rovini yopadi va
   * mijozga botda xabar beradi. IDEMPOTENT: shu buyurtmaga bog'langan
   * so'rov bo'lsa hech narsa qilinmaydi (navbat qayta yetkazishi mumkin).
   */
  async convertForOrder(order: Order): Promise<number> {
    if (!order.customerId) return 0;
    const already = await this.repo.findOne({
      where: { companyId: order.companyId, orderId: order.id },
      select: ['id'],
    });
    if (already) return 0;
    // Mijozning HAMMA ochiq so'rovi shu buyurtmaga aylanadi: bir odamdan
    // ham javobsiz qo'ng'iroq, ham botdagi so'rov ochiq turishi mumkin —
    // bittasi qolsa operator buyurtmasi ochilgan mijozga yana qo'ng'iroq
    // qilardi. Eski (2026-11-19 gacha) javobsiz qo'ng'iroq so'rovida odam
    // bazada yo'q — shuning uchun RAQAM bo'yicha ham izlanadi va bog'lanadi.
    const phoneKeys = [
      phoneMatchKey(order.customer?.phoneNumber),
      phoneMatchKey(order.customer?.phoneNumber2),
    ].filter((k): k is string => !!k);
    const qb = this.repo
      .createQueryBuilder('r')
      .select(['r.id', 'r.source'])
      .where('r.companyId = :companyId', { companyId: order.companyId })
      .andWhere("r.status = 'pending'")
      .andWhere(
        new Brackets((w) => {
          w.where('r.customerId = :customerId', {
            customerId: order.customerId,
          });
          if (phoneKeys.length) {
            w.orWhere(
              "(r.customer_id IS NULL AND RIGHT(regexp_replace(COALESCE(r.customer_phone, ''), '\\D', '', 'g'), 9) IN (:...phoneKeys))",
              { phoneKeys },
            );
          }
        }),
      );
    const pending = await qb.getMany();
    if (!pending.length) return 0;
    const res = await this.repo.update(
      { id: In(pending.map((r) => r.id)), status: 'pending' },
      {
        status: 'converted',
        orderId: order.id,
        customerId: order.customerId,
        handledById: order.operatorId ?? null,
        handledAt: new Date(),
        callingById: null,
        callingAt: null,
      },
    );
    if (!res.affected) return 0;
    // Buyurtma ochildi — demak gaplashilgan (agar bu birinchisi bo'lsa).
    await this.repo.query(
      `UPDATE customer_order_requests
          SET first_contact_at = COALESCE(first_contact_at, now()),
              first_contact_by_id = COALESCE(first_contact_by_id, $2)
        WHERE id = ANY($1) AND order_id = $3`,
      [pending.map((r) => r.id), order.operatorId ?? null, order.id],
    );
    // «So'rovingiz bo'yicha buyurtma ochildi» — faqat mijoz O'ZI so'rov
    // yuborgan bo'lsa. Faqat qo'ng'iroq qilgan odamga bu gap tushunarsiz.
    if (
      pending.some((r) =>
        CUSTOMER_SUBMITTED_SOURCES.includes(r.source as never),
      )
    ) {
      await this.notifyCustomerOrderOpened(order, true);
    }
    return res.affected;
  }

  /**
   * Buyurtma ochildi — mijozga tasdiq, qanday ochilgan bo'lsa ham (operator
   * telefonda, do'konda, Instagram'dan). Ilgari faqat mijoz botda/Kabinetda
   * O'ZI so'rov yuborgan bo'lsa ketardi: qo'ng'iroq qilgan odam keyingi
   * xabarni faqat haydovchi yo'lga chiqqanda olardi. So'rov yo'li bilan
   * allaqachon yuborilgan bo'lsa takrorlanmaydi (`orderOpened:` belgisi).
   */
  async notifyOrderOpened(order: Order): Promise<void> {
    await this.notifyCustomerOrderOpened(order, false);
  }

  // ─── Operator qo'ng'irog'i ───────────────────────────────────────────

  /**
   * Operator «Qo'ng'iroqni qayd etish» formasida natijani yozdi — har
   * qiziqish murojaat bo'lib qoladi (voronka bitta: bot, javobsiz
   * qo'ng'iroq va operator qabul qilgan qo'ng'iroq bir ro'yxatda).
   *
   * Odamning OCHIQ murojaati bo'lsa (botdan yozgan, javobsiz qo'ng'iroq
   * qilgan, avval «keyinroq» deyilgan) — o'sha yopiladi/yangilanadi; aks
   * holda `source = 'call'` bilan yangisi yoziladi. Operator o'zi
   * gaplashgan — birinchi bog'lanish shu payt.
   */
  async recordOperatorCall(input: {
    customer: Pick<
      Customer,
      'id' | 'fullName' | 'phoneNumber' | 'phoneNumber2' | 'nameUnknown'
    >;
    userId: string;
    /** Odam shu qo'ng'iroqda bazaga yangi yozildi («Soxta» o'chira olsin). */
    isNewCustomer: boolean;
    /**
     * Operator tanlagan kanal — faqat YANGI murojaatga yoziladi; ochiq
     * murojaatning kanali (masalan botdan) o'zgarmaydi.
     */
    channel?: ContactChannel | null;
    outcome:
      | { kind: 'order'; order: Order }
      | {
          kind: 'callback';
          callbackAt: Date;
          deferReason: string | null;
          note: string | null;
        }
      | { kind: 'declined'; declineReason: string; note: string | null };
  }): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const { customer, userId, outcome } = input;
    const now = new Date();
    // Odam yaqinda reklama raqamiga qo'ng'iroq qilgan bo'lsa — o'sha reklama.
    const campaign = await campaignForRecentCall(this.repo.manager, companyId, [
      customer.phoneNumber,
      customer.phoneNumber2,
    ]);
    if (campaign && input.isNewCustomer) {
      await this.customerRepo.update(
        { id: customer.id, companyId, campaignId: IsNull() },
        { campaignId: campaign.id },
      );
    }
    const campaignFields = campaign ? { campaignId: campaign.id } : {};

    if (outcome.kind === 'order') {
      const order = Object.assign(outcome.order, {
        customer: { ...outcome.order.customer, ...customer },
      });
      const converted = await this.convertForOrder(order);
      // Ochiq murojaat shu buyurtma bilan yopilgan (hozir yoki navbatda) —
      // reklamasi yo'qolmasin.
      if (campaign) {
        await this.repo.update(
          { companyId, orderId: order.id, campaignId: IsNull() },
          campaignFields,
        );
      }
      if (converted > 0) return;
      const linked = await this.repo.exist({
        where: { companyId, orderId: order.id },
      });
      if (linked) return;
      await this.repo.save(
        this.callRow(companyId, input, now, {
          ...campaignFields,
          status: 'converted',
          orderId: order.id,
          handledById: userId,
          handledAt: now,
        }),
      );
      return;
    }

    const open = await this.findOpenFor(companyId, customer);
    const actor = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id', 'fullName'],
    });

    if (outcome.kind === 'callback') {
      const attempt: OrderRequestAttempt = {
        at: now.toISOString(),
        byId: userId,
        byName: actor?.fullName ?? null,
        result: 'callback',
        callbackAt: outcome.callbackAt.toISOString(),
      };
      const fields = {
        callbackAt: outcome.callbackAt,
        deferReason: outcome.deferReason,
        rejectReason: outcome.note,
        handledById: userId,
        handledAt: now,
        callingById: null,
        callingAt: null,
      };
      if (open) {
        await this.repo.update(
          { id: open.id, status: 'pending' },
          {
            ...fields,
            ...(open.campaignId ? {} : campaignFields),
            attemptLog: [...(open.attemptLog ?? []), attempt],
            ...(open.ownerId ? {} : { ownerId: userId, ownerAt: now }),
            ...(open.firstContactAt
              ? {}
              : { firstContactAt: now, firstContactById: userId }),
          },
        );
        return;
      }
      await this.repo.save(
        this.callRow(companyId, input, now, {
          status: 'pending',
          ...fields,
          ...campaignFields,
          attemptLog: [attempt],
        }),
      );
      return;
    }

    const declined = {
      status: 'declined' as const,
      declineReason: outcome.declineReason as OrderRequestDeclineReason,
      rejectReason: outcome.note,
      handledById: userId,
      handledAt: now,
      callingById: null,
      callingAt: null,
    };
    if (open) {
      await this.repo.update(
        { id: open.id, status: 'pending' },
        {
          ...declined,
          ...(open.campaignId ? {} : campaignFields),
          ...(open.firstContactAt
            ? {}
            : { firstContactAt: now, firstContactById: userId }),
        },
      );
      return;
    }
    await this.repo.save(
      this.callRow(companyId, input, now, { ...declined, ...campaignFields }),
    );
  }

  /**
   * Oldindan REJALASHTIRILGAN qo'ng'iroq (AI tavsiyasi: qaytmay qo'ygan
   * mijozga qo'ng'iroq qiling) — hech kim gaplashmagan, shuning uchun
   * birinchi bog'lanish yozilmaydi va manba `outreach` (kiruvchi
   * qiziqish emas — voronkada alohida). Ochiq murojaat bo'lsa — yo'q.
   */
  async schedulePlannedCall(input: {
    customer: Pick<
      Customer,
      'id' | 'fullName' | 'phoneNumber' | 'phoneNumber2' | 'nameUnknown'
    >;
    userId: string;
    callbackAt: Date;
    note: string | null;
    /** Mas'ul — berilmasa rejalashtirgan odam. */
    ownerId?: string;
    winback?: boolean;
  }): Promise<CustomerOrderRequest | null> {
    const companyId = this.tenantService.requireCompanyId();
    if (await this.findOpenFor(companyId, input.customer)) return null;
    const owner = input.ownerId ?? input.userId;
    const saved = await this.repo.save(
      this.callRow(
        companyId,
        {
          customer: input.customer,
          userId: input.userId,
          isNewCustomer: false,
        },
        new Date(),
        {
          source: 'outreach',
          status: 'pending',
          callbackAt: input.callbackAt,
          rejectReason: input.note,
          handledById: input.userId,
          firstContactAt: null,
          firstContactById: null,
          ownerId: owner,
          winback: input.winback ?? false,
        },
      ),
    );
    // O'zi «hozir» ga rejalashtirgan odamga «vaqti keldi» eslatmasi
    // yuborilmaydi — o'zi hozirgina qilgan ishi; murojaat «Vaqti keldi» da.
    if (
      owner === input.userId &&
      input.callbackAt.getTime() <= Date.now() + 60_000
    ) {
      await this.claim(
        companyId,
        `orderReqCallback:${saved.id}:${input.callbackAt.getTime()}`,
      );
    }
    return saved;
  }

  /**
   * «Mijozlar → Yo'qotilgan» → «Qo'ng'iroq rejalashtirish» (bittasi yoki
   * bir nechtasi birdan): hoziroq «Vaqti keldi» ga tushadigan QAYTARISH
   * murojaati (`winback`). Ochiq murojaati bor odamga yangisi ochilmaydi —
   * o'sha qaytadi. Mas'ul boshqa xodim bo'lsa unga eslatma (bitta xabarga
   * yig'iladi), o'ziga bo'lsa — xabarsiz.
   */
  async planCallsFor(
    customerIds: string[],
    user: AuthUser,
    ownerId?: string | null,
  ): Promise<{ created: number; existing: number; requestIds: string[] }> {
    const companyId = this.tenantService.requireCompanyId();
    const ids = [...new Set(customerIds)].slice(0, 200);
    if (!ids.length) return { created: 0, existing: 0, requestIds: [] };
    if (ownerId && ownerId !== user.userId) {
      const ok = await this.userRepo.count({
        where: {
          id: ownerId,
          companyId,
          isActive: true,
          role: In([
            UserRole.OPERATOR,
            UserRole.MANAGER,
            UserRole.COMPANY_ADMIN,
          ]),
        },
      });
      if (!ok) throw new BadRequestException("Mas'ul xodim topilmadi");
    }
    const customers = await this.customerRepo.find({
      where: { id: In(ids), companyId },
    });
    let created = 0;
    let existing = 0;
    const requestIds: string[] = [];
    const now = new Date();
    for (const customer of customers) {
      const open = await this.findOpenFor(companyId, customer);
      if (open) {
        existing += 1;
        requestIds.push(open.id);
        continue;
      }
      const made = await this.schedulePlannedCall({
        customer,
        userId: user.userId,
        callbackAt: now,
        note: "Odatdagi vaqtida qaytmagan doimiy mijoz — qaytarish qo'ng'irog'i",
        ownerId: ownerId || user.userId,
        winback: true,
      });
      if (made) {
        created += 1;
        requestIds.push(made.id);
      }
    }
    return { created, existing, requestIds };
  }

  /** Bitta mijoz — eski «Natijalar» tugmasi uchun. */
  async planCallFor(
    customerId: string,
    user: AuthUser,
  ): Promise<{ requestId: string; created: boolean }> {
    const r = await this.planCallsFor([customerId], user);
    if (!r.requestIds.length) throw new NotFoundException('Mijoz topilmadi');
    return { requestId: r.requestIds[0], created: r.created > 0 };
  }

  /**
   * «Mijozlar → Yo'qotilgan» ro'yxati: har mijozning ritmi, qancha
   * kechikkani va QAYTARISH holati (oxirgi qaytarish murojaati). Ro'yxat
   * chip soni bilan bitta qoidadan (`lapsedForStage`).
   */
  async winbackList() {
    const companyId = this.tenantService.requireCompanyId();
    const now = new Date();
    const histories = await loadCustomerHistories(
      this.repo.manager.connection,
      companyId,
    );
    const lapsed = lapsedForStage(histories, now);
    const ids = lapsed.map((c) => c.id);
    const info = new Map<
      string,
      { phone: string | null; address: string | null; lastAt: Date | null }
    >();
    const reqs = new Map<
      string,
      {
        id: string;
        status: string;
        winback: boolean;
        first_contact_at: Date | null;
        callback_at: Date | null;
        owner_name: string | null;
        decline_reason: string | null;
        defer_reason: string | null;
        created_at: Date;
      }
    >();
    if (ids.length) {
      const rows: {
        id: string;
        phone: string | null;
        address: string | null;
        last_at: Date | null;
      }[] = await this.repo.query(
        `SELECT c.id, c.phone_number AS phone, c.address,
                (SELECT MAX(o.created_at) FROM orders o
                  WHERE o.customer_id = c.id AND o.status = 'completed') AS last_at
           FROM customers c WHERE c.company_id = $1 AND c.id = ANY($2::uuid[])`,
        [companyId, ids],
      );
      for (const r of rows) {
        info.set(r.id, {
          phone: r.phone,
          address: r.address,
          lastAt: r.last_at,
        });
      }
      // Oxirgi 180 kundagi eng so'nggi murojaat: ochiq bo'lsa — o'sha,
      // aks holda oxirgi qaytarish murojaati (natijasi bilan).
      type ReqRow = (typeof reqs extends Map<string, infer V> ? V : never) & {
        customer_id: string;
      };
      const rq: ReqRow[] = await this.repo.query(
        `SELECT DISTINCT ON (r.customer_id) r.customer_id, r.id, r.status, r.winback,
                  r.first_contact_at, r.callback_at, r.decline_reason, r.defer_reason,
                  r.created_at, u.full_name AS owner_name
             FROM customer_order_requests r
             LEFT JOIN users u ON u.id = r.owner_id
            WHERE r.company_id = $1 AND r.customer_id = ANY($2::uuid[])
              AND r.status <> 'merged'
              AND (r.status = 'pending'
                   OR (r.winback AND r.created_at >= now() - interval '180 days'))
            ORDER BY r.customer_id, (r.status = 'pending') DESC, r.created_at DESC`,
        [companyId, ids],
      );
      for (const r of rq) reqs.set(r.customer_id, r);
    }
    const items = lapsed.map((c) => {
      const i = info.get(c.id);
      const r = reqs.get(c.id);
      let state: 'none' | 'planned' | 'talked' | 'declined' | 'open' = 'none';
      if (r) {
        if (r.status === 'pending') {
          state = !r.winback
            ? 'open'
            : r.first_contact_at
              ? 'talked'
              : 'planned';
        } else if (r.status === 'declined' || r.status === 'not_order') {
          state = 'declined';
        } else if (r.status === 'unreachable' || r.status === 'fake') {
          state = 'none';
        }
      }
      return {
        id: c.id,
        name: c.name,
        phone: i?.phone ?? null,
        address: i?.address ?? null,
        orders: c.orders,
        spent: c.spent,
        typicalGapDays: c.typicalGapDays,
        silentDays: c.silentDays,
        overdueDays: Math.max(0, c.silentDays - c.typicalGapDays),
        lastOrderAt: i?.lastAt ?? null,
        state,
        request: r
          ? {
              id: r.id,
              status: r.status,
              ownerName: r.owner_name,
              callbackAt: r.callback_at,
              declineReason: r.decline_reason,
              deferReason: r.defer_reason,
            }
          : null,
      };
    });
    // Qo'ng'iroq qilinmaganlar tepada (eng qimmat mijoz birinchi).
    const order = { none: 0, planned: 1, open: 2, talked: 3, declined: 4 };
    items.sort((a, b) => order[a.state] - order[b.state] || b.spent - a.spent);
    const count = (st: string) => items.filter((x) => x.state === st).length;
    const returned = await this.winbackReturned(companyId, 30);
    return {
      total: items.length,
      states: {
        none: count('none'),
        planned: count('planned') + count('open'),
        talked: count('talked'),
        declined: count('declined'),
      },
      returned,
      items,
    };
  }

  /** Qaytarish qo'ng'irog'idan keyin buyurtma bergan mijozlar (oxirgi N kun). */
  async winbackReturned(companyId: string, days: number) {
    const [row]: { n: string; revenue: string }[] = await this.repo.query(
      `SELECT COUNT(DISTINCT r.customer_id) AS n,
              COALESCE(SUM(o.total_amount), 0) AS revenue
         FROM customer_order_requests r
         JOIN orders o ON o.id = r.order_id AND o.status <> 'cancelled'
        WHERE r.company_id = $1 AND r.winback
          AND r.status = 'converted'
          AND r.handled_at >= now() - make_interval(days => $2)`,
      [companyId, days],
    );
    return { count: Number(row?.n) || 0, revenue: Number(row?.revenue) || 0 };
  }

  /** Operator yozgan qo'ng'iroq — yangi murojaat qatori. */
  private callRow(
    companyId: string,
    input: {
      customer: Pick<
        Customer,
        'id' | 'fullName' | 'phoneNumber' | 'nameUnknown'
      >;
      userId: string;
      isNewCustomer: boolean;
      channel?: ContactChannel | null;
    },
    now: Date,
    fields: Partial<CustomerOrderRequest>,
  ): CustomerOrderRequest {
    return this.repo.create({
      companyId,
      customerId: input.customer.id,
      customerName: input.customer.nameUnknown ? null : input.customer.fullName,
      customerPhone: input.customer.phoneNumber,
      chatId: null,
      source: 'call',
      channel: input.channel ?? 'call',
      newCustomer: input.isNewCustomer,
      services: [],
      preferredWhen: 'agree',
      firstContactAt: now,
      firstContactById: input.userId,
      // Qo'ng'iroqni yozgan odam — mas'ul: ilgari bo'sh qolib, o'zi
      // gaplashgan murojaatda «Hech kim olmagan — oling» chiqardi.
      ownerId: input.userId,
      ownerAt: now,
      ...fields,
    });
  }

  /** Odamning ochiq murojaati — mijoz bo'yicha yoki (eski yozuvda) raqam bo'yicha. */
  private async findOpenFor(
    companyId: string,
    customer: Pick<Customer, 'id' | 'phoneNumber' | 'phoneNumber2'>,
  ): Promise<CustomerOrderRequest | null> {
    const keys = [
      phoneMatchKey(customer.phoneNumber),
      phoneMatchKey(customer.phoneNumber2),
    ].filter((k): k is string => !!k);
    const qb = this.repo
      .createQueryBuilder('r')
      .where('r.companyId = :companyId', { companyId })
      .andWhere("r.status = 'pending'")
      .andWhere(
        new Brackets((w) => {
          w.where('r.customerId = :customerId', { customerId: customer.id });
          if (keys.length) {
            w.orWhere(
              "(r.customer_id IS NULL AND RIGHT(regexp_replace(COALESCE(r.customer_phone, ''), '\\D', '', 'g'), 9) IN (:...keys))",
              { keys },
            );
          }
        }),
      )
      .orderBy('r.createdAt', 'ASC');
    return qb.getOne();
  }

  // ─── Qayta qo'ng'iroq eslatmasi ──────────────────────────────────────

  /**
   * Belgilangan vaqt kelganda — qayta qo'ng'iroqni belgilagan operatorga
   * (u bo'lmasa — operatorlarga) eslatma. Takrorlanmaydi: claim kaliti
   * vaqtni ham o'z ichiga oladi, ya'ni vaqt ko'chirilsa yangi eslatma.
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async callbackReminders(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const now = new Date();
      const due = await this.repo.find({
        where: {
          status: 'pending',
          callbackAt: Between(
            new Date(now.getTime() - CALLBACK_REMINDER_WINDOW_MS),
            now,
          ),
        },
      });
      // Bitta tikda bir odamga kelganlari BITTA xabarga yig'iladi: 6 ta
      // mijozga birdan rejalashtirilsa 6 ta alohida xabar shovqin edi.
      const byRecipient = new Map<
        string,
        { companyId: string; items: CustomerOrderRequest[] }
      >();
      for (const r of due) {
        const key = `orderReqCallback:${r.id}:${r.callbackAt!.getTime()}`;
        if (!(await this.claim(r.companyId, key))) continue;
        // Ko'chirilgan sotuv qo'ng'irog'i va AI rejasida urinish yo'q —
        // vaqtni belgilagan odam `handled_by_id` da.
        const lastBy =
          [...(r.attemptLog ?? [])]
            .reverse()
            .find((a) => a.result === 'callback')?.byId ?? r.handledById;
        // Mas'ul — eslatma unga (murojaat boshqaga berilgan bo'lsa ham
        // yangi egasiga); mas'ulsiz bo'lsa vaqtni belgilagan odamga.
        const { doers: ids } = await this.recipients.forLead(
          r.companyId,
          r.ownerId ?? lastBy,
        );
        for (const recipientId of ids) {
          const k = `${r.companyId}:${recipientId}`;
          const g = byRecipient.get(k) ?? { companyId: r.companyId, items: [] };
          g.items.push(r);
          byRecipient.set(k, g);
        }
      }
      for (const [k, g] of byRecipient) {
        const recipientId = k.slice(g.companyId.length + 1);
        await this.notifications.deliver(
          g.companyId,
          [callbackReminderNotification(recipientId, g.items)],
          [],
          null,
        );
      }
    } catch (err) {
      this.logger.warn(`Qayta qo'ng'iroq eslatmasi: ${String(err)}`);
    }
  }

  // ─── Mijoz bizdan kutib qoldi ────────────────────────────────────────

  /**
   * Bir kundan beri javob kutayotgan mijozlar — ish qiladigan odamga BITTA
   * xabar (mas'ul, bo'lmasa operatorlar). Bunday murojaat o'zi yopilmaydi
   * (`autoCloseStale`), shuning uchun eslatma sozlamasiz ishlaydi; «Murojaat
   * javobsiz qolsa» (`slowResponseAlerts`) esa rahbarga, daqiqalar bo'yicha.
   * Har kutish ikki marta: 1 kunda va 3 kunda — har kuni eslatish shovqin.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async owedReminderTick(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.owedReminders(new Date()).catch((err) =>
      this.logger.warn(`Javob kutayotgan mijoz eslatmasi: ${String(err)}`),
    );
  }

  /** Bir yurish — test uchun ochiq. Qaytaradi: nechta xabar ketdi. */
  async owedReminders(now: Date): Promise<number> {
    const hour = businessHour(now);
    if (hour < 9 || hour >= 19) return 0;
    const rows: {
      id: string;
      company_id: string;
      owner_id: string | null;
      customer_name: string | null;
      customer_phone: string | null;
      since: Date;
      customer_bot_settings: unknown;
      attendance_rules: unknown;
    }[] = await this.repo.query(
      `SELECT x.* FROM (
         SELECT r.id, r.company_id, r.owner_id, r.customer_name, r.customer_phone,
                ${leadOwedSql('r')} AS since,
                co.customer_bot_settings, co.attendance_rules
           FROM customer_order_requests r
           JOIN companies co ON co.id = r.company_id AND co.is_active = true
          WHERE r.status = 'pending') x
        WHERE x.since < $1::timestamptz - interval '1 day'
          AND x.since > $1::timestamptz - interval '14 days'
        ORDER BY x.since ASC
        LIMIT 500`,
      [now],
    );
    const byPerson = new Map<
      string,
      { companyId: string; recipientId: string; items: typeof rows }
    >();
    const open = new Map<string, boolean>();
    for (const r of rows) {
      if (!open.has(r.company_id)) {
        const schedule = customerSchedule({
          hours: sanitizeCustomerBotSettings(r.customer_bot_settings).hours,
          calendar: workCalendarOf(r.attendance_rules),
          at: now,
        });
        open.set(r.company_id, schedule.openNow !== false);
      }
      if (!open.get(r.company_id)) continue;
      const since = new Date(r.since);
      const step = now.getTime() - since.getTime() >= 3 * 86_400_000 ? 3 : 1;
      const key = `orderReqOwed:${r.id}:${since.toISOString()}:${step}`;
      if (!(await this.claim(r.company_id, key))) continue;
      const { doers } = await this.recipients.forLead(r.company_id, r.owner_id);
      for (const recipientId of doers) {
        const k = `${r.company_id}:${recipientId}`;
        const g = byPerson.get(k) ?? {
          companyId: r.company_id,
          recipientId,
          items: [],
        };
        g.items.push(r);
        byPerson.set(k, g);
      }
    }
    for (const g of byPerson.values()) {
      const names = g.items
        .slice(0, 3)
        .map((r) => r.customer_name || r.customer_phone)
        .filter(Boolean)
        .join(', ');
      const days = Math.floor(
        (now.getTime() - new Date(g.items[0].since).getTime()) / 86_400_000,
      );
      const count = g.items.length;
      await this.notifications.deliver(
        g.companyId,
        [
          {
            recipientId: g.recipientId,
            category: NotificationCategory.TASK,
            type: 'order_request_owed',
            title: `${count} ta mijoz javobingizni kutyapti`,
            body: [
              names ? `Kimlar: ${names}` : null,
              `Eng ko'p kutgani: ${days} kun`,
            ]
              .filter(Boolean)
              .join(' · '),
            data: {
              url:
                count === 1
                  ? `/order-requests?scope=all&view=waiting&id=${g.items[0].id}`
                  : '/order-requests',
              msg: 'order_request_owed',
              count,
              days,
              ...(names ? { names } : {}),
            },
          },
        ],
        [],
        null,
      );
    }
    return byPerson.size;
  }

  // ─── Javob tezligi ogohlantirishi ────────────────────────────────────

  /**
   * Javob muddati signallari (egasi, 2026-12-26): tugashiga oz qolganda —
   * operatorning O'ZIGA, o'tib ketganda — rahbar va menejerga. Qachonligi
   * `reply-deadline.ts` dan (ekrandagi rang bilan bitta), faqat ish vaqtida.
   * Bir odamga bir yurishda bitta xabar; rahbarga 15 daqiqada ko'pi bilan
   * bitta. Har kutish bir marta aytiladi: mijoz keyin yana yozib kutsa — yangi.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async slowResponseTick(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.slowResponseAlerts(new Date());
  }

  /** Bir yurish — test va qo'lda chaqirish uchun ochiq. Rahbarga aytilganlar soni. */
  async slowResponseAlerts(now: Date): Promise<number> {
    let sent = 0;
    try {
      const companies: {
        id: string;
        timing_rules: CompanyTimingRules | null;
        customer_bot_settings: unknown;
        attendance_rules: unknown;
      }[] = await this.repo.query(
        `SELECT id, timing_rules, customer_bot_settings, attendance_rules
           FROM companies c
          WHERE is_active = true
            AND EXISTS (SELECT 1 FROM customer_order_requests r
                         WHERE r.company_id = c.id AND r.status = 'pending')`,
      );
      for (const c of companies) {
        const clock = replyClockOf({
          timingRules: c.timing_rules,
          customerBotSettings: c.customer_bot_settings,
          attendanceRules: c.attendance_rules,
        });
        if (clock.minutes <= 0 || !replyOpen(now, clock)) continue;
        // Bittasi yiqilsa qolgan korxonalar signalsiz qolmasin.
        try {
          sent += await this.signalLeads(c.id, clock, now);
        } catch (err) {
          this.logger.warn(`Javob muddati signali (${c.id}): ${String(err)}`);
        }
      }
    } catch (err) {
      this.logger.warn(`Javob muddati signali: ${String(err)}`);
    }
    return sent;
  }

  private async signalLeads(
    companyId: string,
    clock: ReplyClock,
    now: Date,
  ): Promise<number> {
    const rows: OpenLeadRow[] = await this.repo.query(LEAD_SIGNALS_SQL, [
      companyId,
    ]);
    const signals = rows
      .flatMap((row) => {
        const lead = todoLead(row, clock);
        if (!lead) return [];
        // Va'da qilingan qo'ng'iroq: vaqti kelganda operatorga eslatma bor
        // (`callbackReminders`), bu yerda faqat o'tib ketgani.
        const times =
          lead.kind === 'due'
            ? { warnAt: null, replyBy: replyTimes(lead.since, clock).replyBy }
            : { warnAt: lead.warnAt, replyBy: lead.replyBy };
        return [
          {
            ...lead,
            ...times,
            ownerId: row.owner_id,
            canWrite: !!row.can_write,
          },
        ];
      })
      // Juda eskisi — boshqa eslatmaning ishi (`owedReminders`).
      .filter((l) => now.getTime() - Date.parse(l.since) < 2 * 86_400_000)
      .sort((a, b) => a.since.localeCompare(b.since));
    const passed = (iso: string | null) =>
      !!iso && Date.parse(iso) <= now.getTime();

    const soon = signals.filter((l) => passed(l.warnAt) && !passed(l.replyBy));
    await this.warnOperators(companyId, soon, now);
    const late = signals.filter((l) => passed(l.replyBy));
    await this.warnLate(companyId, late, now);
    return this.warnSupervisors(companyId, late, now);
  }

  /** «Kamolaga 5 daqiqa qoldi» — mas'ulga, hech kim olmagan bo'lsa operatorlarga. */
  private async warnOperators(
    companyId: string,
    leads: SignalLead[],
    now: Date,
  ): Promise<void> {
    const byPerson = new Map<string, typeof leads>();
    for (const l of leads) {
      const key = `orderReqSoon:${l.id}:${l.since}`;
      if (!(await this.claim(companyId, key))) continue;
      const { doers } = await this.recipients.forLead(companyId, l.ownerId);
      for (const id of doers)
        byPerson.set(id, [...(byPerson.get(id) ?? []), l]);
    }
    const inApp = [...byPerson].map(([recipientId, items]) => {
      const one = items.length === 1 ? items[0] : null;
      const left = Math.max(
        1,
        Math.round(
          (Math.min(...items.map((l) => Date.parse(l.replyBy!))) -
            now.getTime()) /
            60_000,
        ),
      );
      const names = signalNames(items);
      return {
        recipientId,
        category: NotificationCategory.TASK,
        type: 'order_request_soon',
        title: one
          ? `${names}: javob berishga ${left} daqiqa qoldi`
          : `${items.length} ta mijozga javob berishga ${left} daqiqa qoldi`,
        body: one ? null : `Kimlar: ${names}`,
        data: {
          url: one
            ? `/order-requests?scope=all&id=${one.id}`
            : '/order-requests',
          msg: one ? 'order_request_soon' : 'order_request_soon_many',
          count: items.length,
          left,
          ...(one
            ? { customer: names, ...(one.canWrite ? {} : { noChat: true }) }
            : { names }),
        },
      } satisfies RoutedNotification;
    });
    if (inApp.length) {
      await this.notifications.deliver(companyId, inApp, [], null);
    }
  }

  /**
   * Muddat o'tdi — ishni qiladigan operatorga (egasi, 2026-12-27): ilgari buni faqat
   * rahbar va menejer bilardi. Rahbar yoki menejer mas'ul bo'lsa unga
   * `order_request_slow` boradi, ikkinchisi kerak emas. O'z mijozi — darrov; hech kim
   * olmaganlari hamma operatorga ketadi, shuning uchun chorak soatda bitta xabarda.
   */
  private async warnLate(
    companyId: string,
    leads: SignalLead[],
    now: Date,
  ): Promise<void> {
    if (!leads.length) return;
    const keyOf = (l: TodoLead) => `orderReqLate:${l.id}:${l.since}`;
    const bosses = new Set(
      await this.recipients.byRoles(companyId, [
        UserRole.COMPANY_ADMIN,
        UserRole.MANAGER,
      ]),
    );
    const known = new Set(
      (
        await this.reminderRepo.find({
          where: { companyId, reminderKey: In(leads.map(keyOf)) },
          select: ['id', 'reminderKey'],
        })
      ).map((r) => r.reminderKey),
    );
    const fresh = leads.filter((l) => !known.has(keyOf(l)));
    const slot = Math.floor(now.getTime() / (15 * 60_000));
    const shared =
      fresh.some((l) => !l.ownerId) &&
      (await this.claim(companyId, `orderReqLateSlot:${slot}`));
    const byPerson = new Map<string, typeof leads>();
    for (const l of fresh) {
      if (!l.ownerId && !shared) continue;
      if (!(await this.claim(companyId, keyOf(l)))) continue;
      const { doers } = await this.recipients.forLead(companyId, l.ownerId);
      for (const id of doers)
        if (!bosses.has(id)) byPerson.set(id, [...(byPerson.get(id) ?? []), l]);
    }
    const inApp = [...byPerson].map(([recipientId, items]) => {
      const one = items.length === 1 ? items[0] : null;
      const names = signalNames(items);
      const call = one?.kind === 'due';
      const minutes = one
        ? Math.max(
            1,
            Math.round((now.getTime() - Date.parse(one.since)) / 60_000),
          )
        : 0;
      return {
        recipientId,
        category: NotificationCategory.TASK,
        type: 'order_request_late',
        title: !one
          ? `${items.length} ta mijozga javob kechikdi`
          : call
            ? `${names}: va'da qilingan qo'ng'iroq kechikdi`
            : `${names}: javob kechikdi`,
        body: one ? null : `Kimlar: ${names}`,
        data: {
          url: one
            ? `/order-requests?scope=all&id=${one.id}`
            : '/order-requests',
          msg: !one
            ? 'order_request_late_many'
            : call
              ? 'order_request_late_call'
              : 'order_request_late',
          count: items.length,
          ...(one
            ? {
                customer: names,
                minutes,
                ...(one.canWrite ? {} : { noChat: true }),
              }
            : { names }),
        },
      } satisfies RoutedNotification;
    });
    if (inApp.length)
      await this.notifications.deliver(companyId, inApp, [], null);
  }

  /** Muddat o'tdi — rahbar va menejerga bitta yig'ma xabar. */
  private async warnSupervisors(
    companyId: string,
    leads: SignalLead[],
    now: Date,
  ): Promise<number> {
    if (!leads.length) return 0;
    const keyOf = (l: TodoLead) => `orderReqSlow:${l.id}:${l.since}`;
    const known = new Set(
      (
        await this.reminderRepo.find({
          where: { companyId, reminderKey: In(leads.map(keyOf)) },
          select: ['id', 'reminderKey'],
        })
      ).map((r) => r.reminderKey),
    );
    const waiting = leads.filter((l) => !known.has(keyOf(l)));
    if (!waiting.length) return 0;
    // Chorak soatda bitta: band kunda har daqiqada alohida xabar shovqin bo'lardi.
    // Navbat band bo'lsa murojaatlar belgilanmaydi — keyingi xabarga tushadi.
    const slot = Math.floor(now.getTime() / (15 * 60_000));
    if (!(await this.claim(companyId, `orderReqSlowSlot:${slot}`))) return 0;
    const fresh: typeof waiting = [];
    for (const l of waiting) {
      if (await this.claim(companyId, keyOf(l))) fresh.push(l);
    }
    if (!fresh.length) return 0;
    const recipients = await this.recipients.byRoles(companyId, [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
    ]);
    if (!recipients.length) return 0;
    const one = fresh.length === 1 ? fresh[0] : null;
    const names = signalNames(fresh);
    const owner = one?.ownerId
      ? await this.userRepo.findOne({
          where: { id: one.ownerId, companyId },
          select: ['id', 'fullName'],
        })
      : null;
    const inApp: RoutedNotification[] = recipients.map((recipientId) => ({
      recipientId,
      watch: true,
      category: NotificationCategory.TASK,
      type: 'order_request_slow',
      title: one
        ? `${names}: javob kechikdi`
        : `${fresh.length} ta mijozga javob kechikdi`,
      body: one
        ? owner?.fullName
          ? `Mas'ul: ${owner.fullName}`
          : null
        : `Kimlar: ${names}`,
      data: {
        url: '/order-requests/overview',
        msg: one ? 'order_request_slow_one' : 'order_request_slow',
        count: fresh.length,
        ...(one
          ? {
              customer: names,
              ...(owner?.fullName ? { owner: owner.fullName } : {}),
            }
          : { names }),
      },
    }));
    await this.notifications.deliver(companyId, inApp, [], null);
    return fresh.length;
  }

  // ─── Ichki ───────────────────────────────────────────────────────────

  private notOpen() {
    return new NotFoundException(
      "So'rov topilmadi yoki allaqachon ko'rib chiqilgan",
    );
  }

  private async claim(companyId: string, reminderKey: string) {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Soxta so'rov bilan YARATILGAN va boshqa izi yo'q mijoz bazadan
   * tozalanadi — aks holda mijozlar ro'yxatida soxta «yangi mijoz» qolardi.
   * Buyurtmasi yoki boshqa so'rovi bo'lsa tegilmaydi. O'chirib bo'lmasa
   * (boshqa jadval bog'langan) — jimgina qoladi, amal yiqilmaydi.
   */
  private async cleanupFakeCustomer(request: CustomerOrderRequest) {
    if (!request.newCustomer || !request.customerId) return;
    const [orders, others] = await Promise.all([
      this.orderRepo.count({ where: { customerId: request.customerId } }),
      this.repo.count({
        where: {
          customerId: request.customerId,
          status: In(['pending', 'converted']),
        },
      }),
    ]);
    if (orders > 0 || others > 0) return;
    try {
      await this.customerRepo.delete({
        id: request.customerId,
        companyId: request.companyId,
      });
    } catch (err) {
      this.logger.warn(
        `Soxta so'rov mijozi o'chirilmadi (${request.customerId}): ${String(err)}`,
      );
    }
  }

  /** Mijozga botda natija haqida xabar (o'z tilida — `meta.textRu`). */
  private async tellCustomer(
    request: CustomerOrderRequest,
    kind: 'no_answer' | 'unreachable' | 'declined',
  ) {
    if (!request.chatId) return;
    // Mijoz so'rov yubormagan (qo'ng'iroq, Instagram): chat keyin ulangan
    // bo'lsa ham «so'rovingiz yopildi» degan gap unga tushunarsiz.
    if (!['telegram', 'bot_chat'].includes(request.source)) return;
    const company = await this.companyRepo.findOne({
      where: { id: request.companyId },
      select: ['id', 'name', 'phone', 'customerPhone'],
    });
    const phone =
      company?.customerPhone?.trim() || company?.phone?.trim() || '';
    const texts = {
      no_answer: {
        uz: `Buyurtma so'rovingiz bo'yicha qo'ng'iroq qildik, lekin javob bo'lmadi. Tez orada yana qo'ng'iroq qilamiz${phone ? ` yoki o'zingiz qo'ng'iroq qiling: ${phone}` : ''}.`,
        ru: `Мы звонили по вашей заявке, но не дозвонились. Скоро перезвоним${phone ? ` — или позвоните нам: ${phone}` : ''}.`,
      },
      unreachable: {
        uz: `Sizga bir necha marta qo'ng'iroq qildik, bog'lana olmadik — so'rov yopildi. Qulay paytda «Buyurtma berish» orqali qayta yuboring${phone ? ` yoki qo'ng'iroq qiling: ${phone}` : ''}.`,
        ru: `Мы несколько раз звонили, но не смогли связаться — заявка закрыта. Отправьте новую через «Оформить заказ»${phone ? ` или позвоните: ${phone}` : ''}.`,
      },
      declined: {
        uz: `So'rovingiz yopildi. Kerak bo'lsa, istalgan payt «Buyurtma berish» orqali qayta yuboring — xursand bo'lamiz.`,
        ru: `Ваша заявка закрыта. Если понадобится — отправьте новую через «Оформить заказ», будем рады.`,
      },
    }[kind];
    const card = (text: string) =>
      COPY.notify(
        company?.name ?? null,
        text,
        null,
        notificationEmoji({ topic: 'customer_pickup' }),
      );
    try {
      await this.notifications.deliver(
        request.companyId,
        [],
        [
          {
            channel: NotificationChannel.TELEGRAM,
            topic: 'customer_pickup',
            to: request.chatId,
            text: card(texts.uz),
            meta: {
              audience: 'customer',
              textRu: card(texts.ru),
              // Kabinetdagi «Xabarlar» nusxasi (ilgari faqat botda edi).
              ...(request.customerId
                ? {
                    feed: {
                      customerId: request.customerId,
                      kind: 'request',
                      title: texts,
                      dedupeKey: `req:${request.id}:${kind}`,
                    } satisfies CustomerFeedDraft,
                  }
                : {}),
            },
          },
        ],
      );
    } catch (err) {
      // Xabar yiqilsa natija baribir yozilgan — amalni yiqitmaymiz.
      this.logger.warn(`Mijozga so'rov xabari ketmadi: ${String(err)}`);
    }
  }

  /**
   * Mijoz so'rovi buyurtmaga aylandi — botda xabar. Busiz mijoz so'rovi
   * qayerda ekanini bilmay qolardi (botdagi so'rov kartasi yo'qoladi).
   */
  private async notifyCustomerOrderOpened(
    input: Order,
    viaRequest: boolean,
  ): Promise<void> {
    if (!input.customer?.telegramChatId) return;
    // Vaqt maydonlari chaqiruvchida tanlanmagan bo'lishi mumkin — to'liq o'qiladi.
    const order =
      (await this.orderRepo.findOne({
        where: { id: input.id, companyId: input.companyId },
        relations: ['customer'],
      })) ?? input;
    const chatId = order.customer?.telegramChatId;
    if (!chatId) return;
    if (
      order.status === OrderLifecycleStatus.CANCELLED ||
      order.status === OrderLifecycleStatus.COMPLETED
    ) {
      return;
    }
    if (!(await this.claim(order.companyId, `orderOpened:${order.id}`))) return;
    const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    const topic = onSite ? 'customer_onsite_visit' : 'customer_pickup';
    const n = order.orderNumber;
    const company = await this.companyRepo.findOne({
      where: { id: order.companyId },
      select: ['id', 'name'],
    });
    // Vaqt kelishilgan bo'lsa — shu xabarning o'zida (alohida xabar shovqin).
    const when = onSite
      ? formatBusinessDate(order.onSiteScheduledAt)
      : formatOrderWindow(order, 'pickup');
    const whenLabel = {
      uz: onSite ? 'Yuvuvchi keladi' : 'Olib ketamiz',
      ru: onSite ? 'Мойщик приедет' : 'Заберём',
    };
    const title = viaRequest
      ? {
          uz: `So‘rovingiz bo‘yicha № ${n} buyurtma ochildi`,
          ru: `По вашей заявке оформлен заказ № ${n}`,
        }
      : {
          uz: `№ ${n} buyurtmangiz ochildi`,
          ru: `Ваш заказ № ${n} оформлен`,
        };
    const card = (text: string, lang: 'uz' | 'ru') =>
      [
        COPY.notify(
          company?.name ?? null,
          text,
          null,
          notificationEmoji({ topic }),
        ),
        when ? `${esc(whenLabel[lang])}: <b>${esc(when)}</b>` : '',
        esc(
          lang === 'uz'
            ? 'Holatini «Buyurtmalarim» da kuzating.'
            : 'Статус — в «Мои заказы».',
        ),
      ]
        .filter(Boolean)
        .join('\n\n');
    await this.notifications.deliver(
      order.companyId,
      [],
      [
        {
          channel: NotificationChannel.TELEGRAM,
          topic,
          to: chatId,
          text: card(title.uz, 'uz'),
          meta: {
            orderId: order.id,
            orderNumber: n,
            audience: 'customer',
            textRu: card(title.ru, 'ru'),
            ...(order.customerId
              ? {
                  feed: {
                    customerId: order.customerId,
                    orderId: order.id,
                    orderNumber: n,
                    kind: 'opened',
                    title,
                    facts: when
                      ? {
                          uz: [[whenLabel.uz, when]],
                          ru: [[whenLabel.ru, when]],
                        }
                      : null,
                    dedupeKey: `opened:${order.id}`,
                  } satisfies CustomerFeedDraft,
                }
              : {}),
          },
        },
      ],
    );
  }

  /** Mijoz tarixi: nechta buyurtma — «yangi yoki doimiy?» savoliga javob. */
  private async customerHistory(
    companyId: string,
    rows: CustomerOrderRequest[],
  ): Promise<Map<string, number>> {
    const ids = [
      ...new Set(rows.map((r) => r.customerId).filter((x): x is string => !!x)),
    ];
    if (!ids.length) return new Map();
    const raw: { customerId: string; n: string }[] = await this.orderRepo
      .createQueryBuilder('o')
      .select('o.customerId', 'customerId')
      .addSelect('COUNT(*)', 'n')
      .where('o.companyId = :companyId', { companyId })
      .andWhere('o.customerId IN (:...ids)', { ids })
      .groupBy('o.customerId')
      .getRawMany();
    return new Map(raw.map((r) => [r.customerId, Number(r.n) || 0]));
  }

  private toView(
    r: CustomerOrderRequest,
    history: Map<string, number>,
    area: Awaited<ReturnType<typeof loadServiceArea>>,
    lead: LeadContext = { owners: new Map(), aiReplied: new Set() },
  ) {
    const lat = r.locationLat != null ? Number(r.locationLat) : null;
    const lng = r.locationLng != null ? Number(r.locationLng) : null;
    // Mijoz yuborgan joy xizmat hududidan tashqarida — operator qo'ng'iroqdan
    // OLDIN bilsin (necha km). Joysiz so'rovda hukm yo'q.
    const areaCheck =
      lat != null && lng != null
        ? serviceAreaCheck(area.area, area.center, { lat, lng })
        : null;
    const callingFresh =
      r.callingAt &&
      Date.now() - new Date(r.callingAt).getTime() <
        ORDER_REQUEST_CALLING_MINUTES * 60_000;
    const servicesCount = r.services?.length ?? 0;
    return {
      id: r.id,
      status: r.status,
      source: r.source,
      // Bot qadamlari, Kabinet yoki AI qoralamasi (faqat `telegram`; eskisida bo'sh).
      via: r.via ?? null,
      submittedAt: r.submittedAt ?? null,
      // E'londan ochilgan formadan yuborilgan bo'lsa — qaysi e'lon (nomi nusxa).
      announcement: r.announcementId
        ? { id: r.announcementId, title: r.announcementTitle ?? '' }
        : null,
      article: r.articleId
        ? { id: r.articleId, title: r.articleTitle ?? '' }
        : null,
      // Lead jarayoni — bosqich va toifa maydonlardan (`lead-pipeline.ts`).
      stage: leadStage({
        status: r.status,
        callbackAt: r.callbackAt,
        ownerId: r.ownerId,
        firstContactAt: r.firstContactAt,
        source: r.source,
        hasAiReply: lead.aiReplied.has(r.id),
      }),
      owner: r.ownerId
        ? {
            id: r.ownerId,
            fullName: lead.owners.get(r.ownerId) ?? null,
            avatarUrl: lead.ownerAvatars?.get(r.ownerId) ?? null,
          }
        : null,
      customerMatchCheck: r.customerMatchCheck,
      // Botdagi suhbat (yozishma va operator javobi shu chat bo'yicha). Mijoz
      // botga ulangan bo'lsa telefon va Instagram murojaatidan ham yoziladi.
      chatId: replyChatId(r),
      // `merged` — qaysi murojaatga qo'shilgani (o'sha yerga havola).
      mergedIntoId: r.mergedIntoId,
      channel: r.channel ?? null,
      missedCalls: r.missedCalls ?? 0,
      lastMissedCallAt: r.lastMissedCallAt,
      // AI suhbatni operatorga o'tkazdi (Instagram VA bot) — «Operator kerak».
      aiHandoffAt: r.aiHandoffAt,
      aiHandoffReason: r.aiHandoffReason,
      instagram: r.instagramSenderId
        ? {
            username: r.instagramUsername,
            profilePic: r.instagramProfilePic,
            // AI agenti suhbatni operatorga o'tkazdi — kartada «Operator kerak».
            aiHandoffAt: r.aiHandoffAt,
            aiHandoffReason: r.aiHandoffReason,
          }
        : null,
      createdAt: r.createdAt,
      fulfillmentMode: r.fulfillmentMode,
      orderType: r.orderType,
      services: r.services ?? [],
      location:
        lat != null &&
        lng != null &&
        Number.isFinite(lat) &&
        Number.isFinite(lng)
          ? { lat, lng }
          : null,
      outsideAreaKm: areaCheck?.outside ? areaCheck.distanceKm : null,
      addressText: r.addressText,
      preferredWhen: r.preferredWhen,
      preferredOn: r.preferredOn,
      preferredTime: r.preferredTime,
      brief: briefView(r.aiBrief),
      promoCode: r.promoCode ?? null,
      comment: r.comment,
      note: r.rejectReason,
      declineReason: r.declineReason,
      attempts: r.attempts,
      // Sozlama kamaytirilgan bo'lsa «4/3-urinish» chiqmasin.
      maxAttempts: Math.max(
        lead.callAttempts ??
          COMPANY_TIMING_DEFAULTS[COMPANY_TIMINGS.LEAD_CALL_ATTEMPTS],
        r.attempts + (r.status === 'pending' ? 1 : 0),
      ),
      attemptLog: r.attemptLog ?? [],
      callbackAt: r.callbackAt,
      deferReason: r.deferReason,
      firstContactAt: r.firstContactAt,
      calling:
        callingFresh && r.callingBy
          ? {
              id: r.callingBy.id,
              fullName: r.callingBy.fullName,
              at: r.callingAt,
            }
          : null,
      blockedUntil:
        r.blockedUntil && r.blockedUntil.getTime() > Date.now()
          ? r.blockedUntil
          : null,
      handledAt: r.handledAt,
      handledBy: r.handledBy
        ? { id: r.handledBy.id, fullName: r.handledBy.fullName }
        : null,
      order: r.order
        ? { id: r.order.id, orderNumber: r.order.orderNumber }
        : null,
      customer: {
        id: r.customer?.id ?? null,
        // Ismi noma'lum odamda ism o'rnida raqam turadi — ekran raqamni o'zi
        // ko'rsatadi, ikki marta chiqmasin.
        fullName: r.customer?.nameUnknown
          ? ''
          : (r.customer?.fullName ?? r.customerName ?? ''),
        phoneNumber: r.customer?.phoneNumber ?? r.customerPhone ?? '',
        address: r.customer?.address ?? null,
        isNew: r.newCustomer,
        /** Mijoz yozuvi o'chirilgan (soxta so'rov tozalangan). */
        removed:
          !r.customer && r.source !== 'missed_call' && r.source !== 'instagram',
        /**
         * Notanish raqam — ismi hali ma'lum emas (javobsiz qo'ng'iroqdan
         * saqlangan odam; eski yozuvlarda odam umuman bazada yo'q).
         */
        unknown:
          r.customer?.nameUnknown === true ||
          (!r.customer && r.source === 'missed_call') ||
          (!r.customer && r.source === 'instagram' && !r.customerName),
        ordersCount: r.customerId ? (history.get(r.customerId) ?? 0) : 0,
        debt: r.customer ? Number(r.customer.debtBalance) || 0 : 0,
      },
    };
  }
}

type SignalLead = TodoLead & { ownerId: string | null; canWrite: boolean };

type SilentRow = {
  id: string;
  company_id: string;
  owner_id: string | null;
  days: number | string;
  name: string | null;
};

/** Xabardagi ismlar: ko'pi bilan uchta. */
function signalNames(leads: TodoLead[]): string {
  return leads
    .slice(0, 3)
    .map(
      (l) =>
        l.name ||
        (l.username ? `@${l.username}` : null) ||
        l.phone ||
        'Telegram mehmoni',
    )
    .join(', ');
}

type LeadContext = {
  owners: Map<string, string>;
  /** Mas'ul rasmi (`users.avatar_url`) — ro'yxat va doskada avatar. */
  ownerAvatars?: Map<string, string | null>;
  aiReplied: Set<string>;
  /** Korxonaning «necha marta qo'ng'iroq qilinadi» si. */
  callAttempts?: number;
};

const INBOX_PAGE_SIZE = 40;

/** AI mazmuni ekranga: `filled` — AI nimani yozishmadan to'ldirgani. */
function briefView(b: CustomerOrderRequest['aiBrief']) {
  return b
    ? {
        covers: b.covers,
        summary: b.summary,
        filled: Object.keys(b.filled).length > 0,
      }
    : null;
}

const inboxListWhere = (view: InboxListView) =>
  view === INBOX_ACTIVE
    ? `r.status = 'pending'`
    : inboxViewWhere(view, '$2::uuid');
/** Murojaatga eslatma — shuncha kungacha oldinga. */
const REMINDER_MAX_DAYS = 30;
/** Avtomatik taqsimlashda «ishda» — shuncha daqiqada tizimda bo'lgan operator. */
const LEAD_ONLINE_MINUTES = 20;
/** Mijoz shuncha kun ichida qaytsa — oldingi operatoriga beriladi. */
const PREVIOUS_OWNER_DAYS = 7;

/** Ro'yxat FROM qismi: korxona, mijoz, oxirgi Instagram xabari, oxirgi bot AI savoli. */
const INBOX_FROM = `FROM customer_order_requests r
  JOIN companies co ON co.id = r.company_id
  LEFT JOIN customers c ON c.id = r.customer_id
  LEFT JOIN LATERAL (
    SELECT m.text, m.direction, m.by_ai, m.sent_at, m.sent_by_id, u.full_name AS by_name,
           jsonb_array_length(m.attachments) AS att
      FROM instagram_messages m
      LEFT JOIN users u ON u.id = m.sent_by_id
     WHERE r.instagram_sender_id IS NOT NULL AND m.company_id = r.company_id
       AND m.ig_account_id = r.instagram_account_id AND m.igsid = r.instagram_sender_id
     ORDER BY m.sent_at DESC LIMIT 1
  ) im ON true
  LEFT JOIN LATERAL (
    SELECT t.text AS question, t.sent_at AS created_at, t.direction, t.by_ai,
           t.sent_by_id, u.full_name AS by_name
      FROM telegram_chat_messages t
      LEFT JOIN users u ON u.id = t.sent_by_id
     WHERE t.company_id = r.company_id AND (t.chat_id = r.chat_id OR t.request_id = r.id)
     ORDER BY t.sent_at DESC LIMIT 1
  ) am ON true`;

type InboxRow = {
  id: string;
  grp: InboxGroup | null;
  waiting_since: Date | null;
  ai_active: boolean | null;
  ig_text: string | null;
  ig_direction: 'in' | 'out' | null;
  ig_by_ai: boolean | null;
  ig_by_id: string | null;
  ig_by_name: string | null;
  bot_by_id: string | null;
  bot_by_name: string | null;
  ig_at: Date | null;
  ig_att: number | null;
  bot_question: string | null;
  bot_at: Date | null;
  bot_direction: 'in' | 'out' | null;
  bot_by_ai: boolean | null;
};

/** Ro'yxat qatori qo'shimchasi: kutish, AI holati va oxirgi xabar (kanal bo'yicha). */
function inboxExtras(row: InboxRow) {
  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  // Ikki kanalli murojaatda — qaysi biri KEYIN bo'lsa.
  const igLast =
    row.ig_at && (!row.bot_at || new Date(row.ig_at) >= new Date(row.bot_at));
  const lastMessage = igLast
    ? {
        text: row.ig_text,
        direction: row.ig_direction ?? 'in',
        byAi: !!row.ig_by_ai,
        by: row.ig_by_id
          ? { id: row.ig_by_id, fullName: row.ig_by_name }
          : null,
        at: iso(row.ig_at)!,
        hasAttachment: (row.ig_att ?? 0) > 0,
      }
    : row.bot_at
      ? {
          text: row.bot_question,
          direction: row.bot_direction ?? 'in',
          byAi: !!row.bot_by_ai,
          by: row.bot_by_id
            ? { id: row.bot_by_id, fullName: row.bot_by_name }
            : null,
          at: iso(row.bot_at)!,
          hasAttachment: false,
        }
      : null;
  return {
    waitingSince: iso(row.waiting_since),
    aiActive: !!row.ai_active,
    /** Ro'yxat sarlavhasi (faqat `view=active`). */
    group: row.grp,
    lastMessage,
  };
}
