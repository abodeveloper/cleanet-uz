import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, Repository } from 'typeorm';
import { NotificationCategory, OrderLifecycleStatus, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  DateRangePeriod,
  DateRangeQueryDto,
} from '../../common/dto/date-range-query.dto';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { TenantService } from '../../common/services/tenant.service';
import {
  isRatingReason,
  LOW_RATING_MAX,
  type RatingReason,
  RATING_REASON_UZ,
} from '../../common/settings/customer-bot';
import {
  COMPLAINT_RESOLUTIONS,
  QualityComplaint,
  type ComplaintLogEntry,
  type ComplaintResolution,
} from '../../entities/quality-complaint.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import {
  attributeComplaints,
  type AttributionRole,
  type DriverRow,
  type WorkRow,
} from './quality-attribution-rules';

/** Shuncha vaqt ochiq tursa rahbar va menejerga bir marta eslatma. */
export const COMPLAINT_REMIND_HOURS = 24;

const COMPLAINT_URL = (orderId: string) =>
  `/follow-ups/complaints?order=${orderId}`;

/**
 * Sifat shikoyatlari — ISH (2026-11-21). Ikki manba bitta qatorga:
 * botdagi 1–3 ⭐ (`openFromBot`, CUSTOMER_RATED hodisasidan) va sifat
 * qo'ng'irog'idagi «norozi» (`openFromCall`). Ikkalasi IDEMPOTENT: ochiq
 * shikoyat bo'lsa unga qo'shiladi. Xabar faqat YANGI shikoyat qo'ng'iroqdan
 * ochilganda (botdan ochilganida router `customer_rating_low` ni allaqachon
 * yuborgan) — bitta shikoyat, bitta xabar.
 */
@Injectable()
export class QualityComplaintsService {
  private readonly logger = new Logger(QualityComplaintsService.name);

  constructor(
    @InjectRepository(QualityComplaint)
    private readonly repo: Repository<QualityComplaint>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tenantService: TenantService,
    private readonly recipients: NotificationRecipientsService,
    private readonly notifications: NotificationsService,
    private readonly permissions: CompanyPermissionsService,
  ) {}

  // ─── Ochilish ─────────────────────────────────────────────────────────

  /** Botdagi past baho → shikoyat (bor bo'lsa — yangilanadi). */
  async openFromBot(companyId: string, orderId: string): Promise<void> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      select: [
        'id',
        'customerId',
        'customerRating',
        'customerRatingComment',
        'customerRatingReason',
        'customerRatingItemIds',
        'customerRatedAt',
      ],
    });
    if (!order?.customerRating || order.customerRating > LOW_RATING_MAX) return;
    const existing = await this.findOpenByOrder(companyId, orderId);
    // Navbat qayta urdi (SHU baho uchun bot yozuvi bor) — takrorlanmaydi. Mijoz
    // «Shikoyat qilish» bilan yangidan yozgan bo'lsa (baho vaqti keyinroq) —
    // ochiq shikoyatga qo'shiladi.
    const lastBot = [...(existing?.log ?? [])].reverse().find((e) => e.kind === 'bot');
    if (
      lastBot &&
      order.customerRatedAt &&
      new Date(lastBot.at).getTime() >= order.customerRatedAt.getTime()
    ) {
      return;
    }
    await this.upsert({
      companyId,
      orderId,
      customerId: order.customerId,
      source: 'bot',
      reason: order.customerRatingReason,
      rating: order.customerRating,
      note: order.customerRatingComment ?? null,
      // Mijoz botda «qaysi buyumda?» ga javob bergan bo'lsa.
      itemIds: await this.ownItems(orderId, order.customerRatingItemIds ?? []),
      userId: null,
      // Botdan ochilganda xabarni router (`customer_rating_low`) yuboradi.
      notify: false,
    });
  }

  /**
   * Sifat qo'ng'irog'idagi 1–3 → shikoyat. Yangi ochilsa rahbar va
   * menejerga xabar (operatorlarga EMAS — ular hal qilmaydi).
   */
  async openFromCall(input: {
    companyId: string;
    orderId: string;
    customerId: string;
    customerName: string;
    note: string | null;
    reason: string | null;
    userId: string;
    itemIds?: string[];
    rating?: number | null;
  }): Promise<void> {
    await this.upsert({
      ...input,
      source: 'call',
      itemIds: input.itemIds ?? [],
      rating: input.rating ?? null,
      notify: true,
    });
  }

  /**
   * Xodim ochgan shikoyat: topshirishda «Mijoz e'tiroz bildirdi» (haydovchi,
   * sex, usta) yoki operator «Shikoyatni qayd etish». Darhol ochiladi va
   * rahbar/menejerga xabar boradi — ertangi qo'ng'iroqni kutmaydi.
   */
  async openFromStaff(
    input: {
      orderId: string;
      kind: 'handover' | 'manual';
      reason: string | null;
      note: string | null;
      itemIds: string[];
    },
    user: AuthUser,
  ) {
    const order = await this.staffOrder(input.orderId, user, input.kind);
    const companyId = order.companyId;
    if (!input.reason && !input.note?.trim()) {
      throw new BadRequestException('Sababni tanlang yoki izoh yozing');
    }
    await this.upsert({
      companyId,
      orderId: order.id,
      customerId: order.customerId,
      source: input.kind,
      reason: input.reason,
      note: input.note?.trim() || null,
      itemIds: await this.ownItems(order.id, input.itemIds),
      rating: null,
      userId: user.userId,
      notify: true,
    });
    if (input.kind === 'handover') {
      await this.markHandover(order.id, 'objection', user.userId);
    }
    return this.findByOrder(order.id);
  }

  async hasOpen(companyId: string, orderId: string): Promise<boolean> {
    return !!(await this.findOpenByOrder(companyId, orderId));
  }

  /** Ekrandan: topshirishda «Hammasi joyida» (faqat belgi). */
  async handoverOk(orderId: string, user: AuthUser) {
    const order = await this.staffOrder(orderId, user, 'handover');
    // Allaqachon e'tiroz yozilgan bo'lsa «joyida» uni bosib qo'ymaydi.
    if (order.handoverCheck === 'objection') return { ok: true };
    await this.markHandover(order.id, 'ok', user.userId);
    return { ok: true };
  }

  /**
   * Shikoyatni xodim yoza oladimi: haydovchi va usta — faqat o'z buyurtmasi
   * (topshirgan odam), qo'lda qayd — faqat ofis (operator, menejer, rahbar).
   * Sexdan beruvchi (sozlanadigan rol) — topshirishda istalgan buyurtma.
   */
  private async staffOrder(orderId: string, user: AuthUser, kind: 'handover' | 'manual') {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      select: [
        'id',
        'companyId',
        'customerId',
        'driverId',
        'deliveryDriverId',
        'onSiteWasherId',
        'handoverCheck',
        'status',
      ],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    const office = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN].includes(user.role);
    if (kind === 'manual') {
      if (!office) throw new ForbiddenException('Shikoyatni ofis xodimi qayd etadi');
      return order;
    }
    // Topshirish — faqat mijozga topshirilgan buyurtmada: aks holda yetkazilmagan
    // buyurtmaning sifat qo'ng'irog'i bekor bo'lib, «joyida» belgisi buzilardi.
    if (order.status !== OrderLifecycleStatus.COMPLETED) {
      throw new BadRequestException('Buyurtma hali mijozga topshirilmagan');
    }
    if (user.role === UserRole.DRIVER) {
      if (order.deliveryDriverId !== user.userId && order.driverId !== user.userId) {
        throw new ForbiddenException('Bu buyurtma sizda emas');
      }
    } else if (user.role === UserRole.ON_SITE_WASHER) {
      if (order.onSiteWasherId !== user.userId) throw new ForbiddenException('Bu buyurtma sizda emas');
    } else if (
      !office &&
      !(await this.permissions.can(
        order.companyId,
        user.userId,
        user.role,
        COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
      ))
    ) {
      // Sexdan beruvchi (sozlanadigan rol) — mijoz o'zi olib ketganda.
      throw new ForbiddenException('Mijozga topshirish sizning ishingiz emas');
    }
    return order;
  }

  /** Topshirishda «Hammasi joyida» — faqat belgi, hech narsani YOPMAYDI. */
  async markHandover(orderId: string, check: 'ok' | 'objection', userId: string) {
    await this.orderRepo.update(
      { id: orderId },
      { handoverCheck: check, handoverCheckById: userId, handoverCheckAt: new Date() },
    );
  }

  /** Bot: past bahodan keyin mijoz qaysi buyum(lar)da muammo borligini aytdi. */
  async setItemsFromCustomer(companyId: string, orderId: string, itemIds: string[]) {
    const c = await this.findOpenByOrder(companyId, orderId);
    if (!c) return;
    const own = await this.ownItems(orderId, itemIds);
    if (!own.length) return;
    c.itemIds = own;
    c.log = [
      ...c.log,
      { at: new Date().toISOString(), kind: 'items', byId: null, byName: null, text: null },
    ];
    await this.repo.save(c);
  }

  /** Bitta yo'l: bor bo'lsa qo'shadi, yo'q bo'lsa ochadi (va kerak bo'lsa xabar). */
  private async upsert(input: {
    companyId: string;
    orderId: string;
    customerId: string | null;
    source: 'bot' | 'call' | 'handover' | 'manual';
    reason: string | null;
    rating: number | null;
    note: string | null;
    itemIds: string[];
    userId: string | null;
    notify: boolean;
  }): Promise<void> {
    const name = input.userId ? await this.actorName(input.userId) : null;
    const entry: ComplaintLogEntry = {
      at: new Date().toISOString(),
      kind: input.source,
      byId: input.userId,
      byName: name,
      text: input.note,
      ...(input.rating != null ? { rating: input.rating } : {}),
    };
    const reason = this.reasonOf(input.reason);
    const flags = {
      ...(input.source === 'bot' ? { fromBot: true, botRating: input.rating } : {}),
      ...(input.source === 'call' ? { fromCall: true } : {}),
      ...(input.source === 'handover' || input.source === 'manual' ? { fromStaff: true } : {}),
    };
    // Topshirishda xodim «joyida» degan bo'lsa — mijoz keyin norozi: nazorat belgisi.
    const order = await this.orderRepo.findOne({
      where: { id: input.orderId },
      select: ['id', 'orderNumber', 'handoverCheck'],
    });
    const saidOk = input.source !== 'handover' && order?.handoverCheck === 'ok';
    const existing = await this.findOpenByOrder(input.companyId, input.orderId);
    // Xodim (topshirishda yoki operator) yozgan shikoyat — kutilayotgan sifat
    // qo'ng'irog'i navbatdan chiqadi (bekor): ish endi «Shikoyatlar» da. Mamnunlik
    // hisobiga kirmaydi.
    if (input.source === 'handover' || input.source === 'manual') {
      await this.repo.query(
        `UPDATE customer_follow_ups SET status = 'cancelled', has_complaint = true
          WHERE company_id = $1 AND order_id = $2 AND kind = 'quality' AND status = 'pending'`,
        [input.companyId, input.orderId],
      );
    }
    if (existing) {
      Object.assign(existing, flags);
      existing.reason = existing.reason ?? reason;
      // Mijoz o'zi ko'rsatgan buyum (bot) xodim taxminidan aniqroq.
      if (input.itemIds.length && (!existing.itemIds?.length || input.source === 'bot')) {
        existing.itemIds = input.itemIds;
      }
      if (input.source === 'bot' && reason) existing.reason = reason;
      existing.handoverSaidOk = existing.handoverSaidOk || saidOk;
      existing.log = [...existing.log, entry];
      await this.repo.save(existing);
      return;
    }
    const created = await this.insertOrIgnore({
      companyId: input.companyId,
      orderId: input.orderId,
      customerId: input.customerId,
      reason,
      itemIds: input.itemIds,
      handoverSaidOk: saidOk,
      log: [entry],
      ...flags,
    });
    if (!created || !input.notify) return;
    const customer = input.customerId
      ? await this.repo.manager.query(`SELECT full_name FROM customers WHERE id = $1`, [input.customerId])
      : [];
    const customerName = (customer[0]?.full_name as string | undefined) ?? 'Mijoz';
    await this.notifySupervisors(input.companyId, (recipientId) => ({
      recipientId,
      category: NotificationCategory.SYSTEM,
      type: 'quality_complaint',
      title: `Sifat bo'yicha shikoyat — № ${order?.orderNumber ?? ''}`,
      body: [
        `Mijoz: ${customerName}`,
        reason ? `Sabab: ${RATING_REASON_UZ[reason]}` : null,
        input.note ? `Izoh: ${input.note}` : null,
        input.source === 'handover' && name ? `Topshirishda yozdi: ${name}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      data: {
        orderId: input.orderId,
        ...(input.customerId ? { customerId: input.customerId } : {}),
        url: COMPLAINT_URL(input.orderId),
        msg: 'quality_complaint',
        customerName,
        ...(order ? { orderNumber: order.orderNumber } : {}),
        ...(reason ? { ratingReason: reason } : {}),
        ...(input.note ? { comment: input.note } : {}),
      },
    }));
  }

  /** Faqat shu buyurtmaning buyumlari (mijoz/klient yuborgan id ga ishonilmaydi). */
  private async ownItems(orderId: string, ids: string[]): Promise<string[]> {
    if (!ids?.length) return [];
    const rows: { id: string }[] = await this.repo.query(
      `SELECT id FROM order_items WHERE order_id = $1 AND id = ANY($2::uuid[])`,
      [orderId, ids],
    );
    return rows.map((r) => r.id);
  }

  // ─── Ro'yxat va tafsilot ──────────────────────────────────────────────

  async list(status: 'open' | 'resolved' | 'all') {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.repo.find({
      where: {
        companyId,
        ...(status === 'all' ? {} : { status }),
      },
      relations: { customer: true, order: true, owner: true },
      order: { createdAt: status === 'resolved' ? 'DESC' : 'ASC' },
      take: 200,
    });
    return rows.map((c) => this.view(c));
  }

  async counts() {
    const companyId = this.tenantService.requireCompanyId();
    const [open, unowned] = await Promise.all([
      this.repo.count({ where: { companyId, status: 'open' } }),
      this.repo.count({ where: { companyId, status: 'open', ownerId: IsNull() } }),
    ]);
    return { open, unowned };
  }

  /** Bitta shikoyat — buyurtmani KIM yuvgan, qadoqlagan, olib kelgan, yetkazgan. */
  async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const c = await this.repo.findOne({
      where: { id, companyId },
      relations: { customer: true, order: true, owner: true },
    });
    if (!c) throw new NotFoundException('Shikoyat topilmadi');
    return { ...this.view(c), staff: await this.staffOf(companyId, c.orderId, c.itemIds ?? []) };
  }

  /** Bildirishnoma havolasi buyurtma bo'yicha keladi. */
  async findByOrder(orderId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const c = await this.repo.findOne({
      where: { companyId, orderId },
      order: { createdAt: 'DESC' },
    });
    return c ? { id: c.id } : { id: null };
  }

  // ─── Natijalar ────────────────────────────────────────────────────────

  /**
   * «Sifat nazorati → Natijalar»: davr bo'yicha (qo'ng'iroq yoki shikoyat
   * shu davrda). Baho BITTA 1–5 shkalada (bot va operator qo'ng'irog'i):
   * «rozi» = 4–5, 1–3 — shikoyat. Xodim kesimi — buyum va ulush bo'yicha
   * (`attributeComplaints`).
   */
  async stats(query: DateRangeQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const range =
      resolveDateRange(query) ?? resolveDateRange({ period: DateRangePeriod.LAST30 })!;
    const p = [companyId, range.from, range.to];
    const n = (v: unknown) => Number(v ?? 0) || 0;
    const [totals, reasons, resolutions, staff, calls, bot] = await Promise.all([
      this.repo.query(
        `SELECT COUNT(*) AS total,
                COUNT(*) FILTER (WHERE status = 'open') AS open,
                COUNT(*) FILTER (WHERE status = 'resolved') AS resolved,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY
                  EXTRACT(EPOCH FROM (resolved_at - created_at::timestamptz)) / 3600)
                  FILTER (WHERE resolved_at IS NOT NULL) AS median_h
           FROM quality_complaints
          WHERE company_id = $1 AND created_at BETWEEN $2 AND $3`,
        p,
      ),
      this.repo.query(
        `SELECT COALESCE(reason, 'unknown') AS reason, COUNT(*) AS n
           FROM quality_complaints
          WHERE company_id = $1 AND created_at BETWEEN $2 AND $3
          GROUP BY 1 ORDER BY n DESC`,
        p,
      ),
      this.repo.query(
        `SELECT resolution, COUNT(*) AS n FROM quality_complaints
          WHERE company_id = $1 AND created_at BETWEEN $2 AND $3 AND resolution IS NOT NULL
          GROUP BY 1 ORDER BY n DESC`,
        p,
      ),
      this.staffAttribution(companyId, range.from, range.to),
      this.repo.query(
        // Operator qo'ng'irog'i — buyurtma botda baholanmagan bo'lsa (aks holda
        // bitta mijoz ikki marta sanalardi: bot bahosi + qo'ng'iroq).
        // Baho bitta shkalada (1–5); eski qo'ng'iroqlarda faqat «rozi/norozi».
        `SELECT CASE WHEN f.rating IS NOT NULL THEN f.rating::text
                     WHEN f.satisfaction IS NULL THEN 'unreachable'
                     ELSE f.satisfaction::text END AS satisfaction, COUNT(*) AS n
           FROM customer_follow_ups f
           LEFT JOIN orders o ON o.id = f.order_id
          WHERE f.company_id = $1 AND f.kind = 'quality' AND f.status = 'completed'
            AND f.operator_id IS NOT NULL AND f.completed_at BETWEEN $2 AND $3
            AND (o.customer_rating IS NULL OR f.satisfaction IS NULL)
          GROUP BY 1`,
        p,
      ),
      this.repo.query(
        `SELECT customer_rating::text AS r, COUNT(*) AS n
           FROM orders
          WHERE company_id = $1 AND customer_rated_at BETWEEN $2 AND $3
            AND customer_rating IS NOT NULL
          GROUP BY 1`,
        p,
      ),
    ]);
    const t = (totals as Record<string, unknown>[])[0] ?? {};
    // Hamma baho bitta 1–5 shkalada: bot bahosi + qo'ng'iroq bahosi; eski
    // qo'ng'iroq «rozi» = 5, «o'rtacha» = 3, «norozi» = 2.
    const LEGACY: Record<string, number> = { satisfied: 5, neutral: 3, dissatisfied: 2 };
    const scores = new Map<number, number>();
    let unreachable = 0;
    for (const r of [
      ...(calls as { satisfaction: string; n: string }[]).map((r) => ({ k: r.satisfaction, n: r.n })),
      ...(bot as { r: string; n: string }[]).map((r) => ({ k: r.r, n: r.n })),
    ]) {
      if (r.k === 'unreachable') {
        unreachable += n(r.n);
        continue;
      }
      const score = LEGACY[r.k] ?? Number(r.k);
      if (score >= 1 && score <= 5) scores.set(score, (scores.get(score) ?? 0) + n(r.n));
    }
    const count = (min: number, max: number) =>
      [...scores].filter(([k]) => k >= min && k <= max).reduce((a, [, v]) => a + v, 0);
    const satisfied = count(4, 5);
    const neutral = count(3, 3);
    const dissatisfied = count(1, 2);
    const rated = satisfied + neutral + dissatisfied;
    const sum = [...scores].reduce((a, [k, v]) => a + k * v, 0);
    return {
      total: n(t.total),
      open: n(t.open),
      resolved: n(t.resolved),
      medianResolveHours: t.median_h == null ? null : Math.round(Number(t.median_h)),
      reasons: (reasons as { reason: string; n: string }[]).map((r) => ({
        reason: r.reason,
        count: n(r.n),
      })),
      resolutions: (resolutions as { resolution: string; n: string }[]).map((r) => ({
        resolution: r.resolution,
        count: n(r.n),
      })),
      staff: staff.rows,
      staffTeam: staff.team,
      satisfaction: {
        rated,
        satisfied,
        neutral,
        dissatisfied,
        unreachable,
        rate: rated >= 5 ? Math.round((satisfied / rated) * 100) : null,
        average: rated >= 5 ? Math.round((sum / rated) * 10) / 10 : null,
        byScore: [5, 4, 3, 2, 1].map((score) => ({ score, count: scores.get(score) ?? 0 })),
      },
    };
  }

  /** «Kimning ishiga shikoyat?» — SQL bu yerda, qoida `attributeComplaints` da. */
  private async staffAttribution(companyId: string, from: Date, to: Date) {
    const workSql = (where: string) =>
      `SELECT w.order_id, w.order_item_id AS item_id, w.role::text AS role, w.worker_id,
              u.full_name AS name, SUM(w.share) AS share
         FROM order_item_work_logs w JOIN users u ON u.id = w.worker_id
        WHERE w.company_id = $1 AND w.status = 'counted' AND w.role::text <> 'extra' AND ${where}
        GROUP BY 1, 2, 3, 4, 5`;
    const driverSql = (where: string) =>
      `SELECT o.id AS order_id, 'driver' AS role, u.id AS worker_id, u.full_name AS name
         FROM orders o JOIN users u ON u.id = o.driver_id WHERE o.company_id = $1 AND ${where}
       UNION ALL
       SELECT o.id, 'delivery_driver', u.id, u.full_name
         FROM orders o JOIN users u ON u.id = o.delivery_driver_id WHERE o.company_id = $1 AND ${where}`;
    const done = `o.status = 'completed' AND COALESCE(o.delivered_at, o.updated_at) BETWEEN $2 AND $3`;
    const doneW = `w.order_id IN (SELECT o.id FROM orders o WHERE o.company_id = $1 AND ${done})`;
    const inQc = (col: string) =>
      `${col} IN (SELECT order_id FROM quality_complaints WHERE company_id = $1 AND created_at BETWEEN $2 AND $3)`;
    const p = [companyId, from, to];
    const [worked, workedDrivers, complaints, complaintWork, complaintDrivers] = await Promise.all([
      this.repo.query(workSql(doneW), p),
      this.repo.query(driverSql(done), p),
      this.repo.query(
        `SELECT qc.order_id, qc.item_ids, qc.reason,
                CASE WHEN qc.handover_said_ok THEN o.handover_check_by_id END AS said_ok_by
           FROM quality_complaints qc JOIN orders o ON o.id = qc.order_id
          WHERE qc.company_id = $1 AND qc.created_at BETWEEN $2 AND $3`,
        p,
      ),
      this.repo.query(workSql(inQc('w.order_id')), p),
      this.repo.query(driverSql(inQc('o.id')), p),
    ]);
    const work = (rows: Record<string, unknown>[]): WorkRow[] =>
      rows.map((r) => ({
        orderId: String(r.order_id),
        itemId: String(r.item_id),
        role: String(r.role) as AttributionRole,
        workerId: String(r.worker_id),
        name: String(r.name ?? ''),
        share: Number(r.share) || 0,
      }));
    const drivers = (rows: Record<string, unknown>[]): DriverRow[] =>
      rows.map((r) => ({
        orderId: String(r.order_id),
        role: String(r.role) as DriverRow['role'],
        workerId: String(r.worker_id),
        name: String(r.name ?? ''),
      }));
    return attributeComplaints({
      worked: work(worked),
      workedDrivers: drivers(workedDrivers),
      complaintWork: work(complaintWork),
      complaintDrivers: drivers(complaintDrivers),
      complaints: (complaints as Record<string, unknown>[]).map((r) => ({
        orderId: String(r.order_id),
        itemIds: Array.isArray(r.item_ids) ? (r.item_ids as string[]) : [],
        reason: (r.reason as string | null) ?? null,
        saidOkBy: (r.said_ok_by as string | null) ?? null,
      })),
    });
  }

  // ─── Amallar ──────────────────────────────────────────────────────────

  async assign(id: string, ownerId: string | null, user: AuthUser) {
    const c = await this.loadOpen(id);
    const target = ownerId ?? user.userId;
    const owner = await this.userRepo.findOne({
      where: {
        id: target,
        companyId: c.companyId,
        isActive: true,
        role: In([UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR]),
      },
      select: ['id', 'fullName'],
    });
    if (!owner) throw new BadRequestException("Mas'ul xodim topilmadi");
    const me = await this.actorName(user.userId);
    c.ownerId = owner.id;
    c.ownerAt = new Date();
    c.log = [
      ...c.log,
      {
        at: new Date().toISOString(),
        kind: 'assigned',
        byId: user.userId,
        byName: me,
        text: owner.fullName,
      },
    ];
    await this.repo.save(c);
    return this.findOne(id);
  }

  async resolve(
    id: string,
    input: { resolution: ComplaintResolution; note?: string | null; reason?: string | null },
    user: AuthUser,
  ) {
    const c = await this.loadOpen(id);
    if (!COMPLAINT_RESOLUTIONS.includes(input.resolution)) {
      throw new BadRequestException("Noto'g'ri yechim");
    }
    const note = input.note?.trim() || null;
    if (input.resolution === 'unfounded' && !note) {
      throw new BadRequestException("«Asossiz» uchun izoh yozing");
    }
    const me = await this.actorName(user.userId);
    c.status = 'resolved';
    c.resolution = input.resolution;
    c.resolutionNote = note;
    c.resolvedById = user.userId;
    c.resolvedAt = new Date();
    if (!c.ownerId) {
      c.ownerId = user.userId;
      c.ownerAt = new Date();
    }
    if (input.reason && isRatingReason(input.reason)) c.reason = input.reason;
    c.log = [
      ...c.log,
      {
        at: new Date().toISOString(),
        kind: 'resolved',
        byId: user.userId,
        byName: me,
        text: note,
      },
    ];
    await this.repo.save(c);
    return this.findOne(id);
  }

  async reopen(id: string, note: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const c = await this.repo.findOne({ where: { id, companyId } });
    if (!c) throw new NotFoundException('Shikoyat topilmadi');
    if (c.status === 'open') return this.findOne(id);
    if (await this.findOpenByOrder(companyId, c.orderId)) {
      throw new BadRequestException('Bu buyurtmada boshqa ochiq shikoyat bor');
    }
    const text = note.trim();
    if (!text) throw new BadRequestException('Sababni yozing');
    c.status = 'open';
    c.resolution = null;
    c.resolvedAt = null;
    c.resolvedById = null;
    c.remindedAt = null;
    c.log = [
      ...c.log,
      {
        at: new Date().toISOString(),
        kind: 'reopened',
        byId: user.userId,
        byName: await this.actorName(user.userId),
        text,
      },
    ];
    await this.repo.save(c);
    return this.findOne(id);
  }

  // ─── Eslatma ──────────────────────────────────────────────────────────

  /** 24 soat ochiq turgan shikoyat — rahbar va menejerga BITTA yig'ilgan xabar. */
  @Cron(CronExpression.EVERY_30_MINUTES)
  async remindStale(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const stale = await this.repo.find({
        where: {
          status: 'open',
          remindedAt: IsNull(),
          createdAt: LessThan(
            new Date(Date.now() - COMPLAINT_REMIND_HOURS * 3_600_000),
          ),
        },
        relations: { customer: true, order: true },
        take: 500,
      });
      const byCompany = new Map<string, QualityComplaint[]>();
      for (const c of stale) {
        byCompany.set(c.companyId, [...(byCompany.get(c.companyId) ?? []), c]);
      }
      for (const [companyId, list] of byCompany) {
        await this.repo.update(
          { id: In(list.map((c) => c.id)) },
          { remindedAt: new Date() },
        );
        const names = list.map(
          (c) =>
            `№ ${c.order?.orderNumber ?? '?'} · ${c.customer?.fullName ?? 'Mijoz'}`,
        );
        await this.notifySupervisors(companyId, (recipientId) => ({
          recipientId,
          category: NotificationCategory.SYSTEM,
          type: 'quality_complaint_overdue',
          title: `${list.length} ta shikoyat 24 soatdan beri hal qilinmagan`,
          body: names.slice(0, 8).join(' · '),
          data: {
            url: '/follow-ups/complaints',
            msg: 'quality_complaint_overdue',
            count: list.length,
            people: names.map((name) => ({ name })),
          },
        }));
      }
    } catch (err) {
      this.logger.warn(`Shikoyat eslatmasi: ${String(err)}`);
    }
  }

  // ─── Yordamchilar ─────────────────────────────────────────────────────

  private reasonOf(code: string | null | undefined): RatingReason | null {
    return code && isRatingReason(code) ? code : null;
  }

  private async insertOrIgnore(
    fields: Partial<QualityComplaint> & { companyId: string; orderId: string },
  ): Promise<boolean> {
    try {
      await this.repo.insert(this.repo.create({ status: 'open', ...fields }));
      return true;
    } catch (err) {
      // Bir vaqtda ikkinchi manba ochgan — unikal indeks to'sdi; o'shanga qo'shamiz.
      const existing = await this.findOpenByOrder(fields.companyId, fields.orderId);
      if (!existing) throw err;
      existing.fromBot = existing.fromBot || !!fields.fromBot;
      existing.fromCall = existing.fromCall || !!fields.fromCall;
      existing.botRating = existing.botRating ?? fields.botRating ?? null;
      existing.reason = existing.reason ?? fields.reason ?? null;
      existing.log = [...existing.log, ...(fields.log ?? [])];
      await this.repo.save(existing);
      return false;
    }
  }

  private findOpenByOrder(companyId: string, orderId: string) {
    return this.repo.findOne({ where: { companyId, orderId, status: 'open' } });
  }

  private async loadOpen(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const c = await this.repo.findOne({ where: { id, companyId } });
    if (!c) throw new NotFoundException('Shikoyat topilmadi');
    if (c.status !== 'open') throw new BadRequestException('Shikoyat allaqachon yopilgan');
    return c;
  }

  private async actorName(userId: string) {
    const u = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id', 'fullName'],
    });
    return u?.fullName ?? null;
  }

  private async notifySupervisors(
    companyId: string,
    build: (recipientId: string) => RoutedNotification,
  ) {
    const ids = await this.recipients.supervisors(companyId);
    if (!ids.length) return;
    try {
      await this.notifications.deliver(companyId, ids.map(build), [], null);
    } catch (err) {
      this.logger.warn(`Shikoyat xabari: ${String(err)}`);
    }
  }

  /**
   * Buyurtmaning ijrochilari BUYUMMA-BUYUM: har buyumni kim yuvgan va
   * qadoqlagan (ish jurnalidagi ulushi bilan — ish haqi bilan bir manba),
   * buyurtma bo'yicha olib kelgan va yetkazgan haydovchi.
   */
  private async staffOf(companyId: string, orderId: string, problemIds: string[]) {
    const items: { id: string; short_id: string; name: string | null; status: string }[] =
      await this.repo.query(
        `SELECT i.id, i.short_id, s.name, i.item_status AS status
           FROM order_items i LEFT JOIN services s ON s.id = i.service_id
          WHERE i.company_id = $1 AND i.order_id = $2
          ORDER BY i.short_id`,
        [companyId, orderId],
      );
    const work: { item_id: string; role: string; id: string; name: string; share: string }[] =
      await this.repo.query(
        `SELECT w.order_item_id AS item_id, w.role::text AS role, u.id, u.full_name AS name,
                SUM(w.share) AS share
           FROM order_item_work_logs w JOIN users u ON u.id = w.worker_id
          WHERE w.company_id = $1 AND w.order_id = $2 AND w.status = 'counted'
            AND w.role::text <> 'extra'
          GROUP BY 1, 2, 3, 4`,
        [companyId, orderId],
      );
    const drivers: { role: string; id: string; name: string }[] = await this.repo.query(
      `SELECT 'driver' AS role, u.id, u.full_name AS name FROM orders o JOIN users u ON u.id = o.driver_id
        WHERE o.company_id = $1 AND o.id = $2
       UNION ALL
       SELECT 'delivery_driver', u.id, u.full_name FROM orders o JOIN users u ON u.id = o.delivery_driver_id
        WHERE o.company_id = $1 AND o.id = $2`,
      [companyId, orderId],
    );
    return {
      items: items
        .filter((i) => i.status !== 'cancelled')
        .map((i) => {
          const rows = work.filter((w) => w.item_id === i.id);
          const total = (role: string) =>
            rows.filter((w) => w.role === role).reduce((a, w) => a + Number(w.share), 0) || 1;
          return {
            id: i.id,
            shortId: i.short_id,
            name: i.name,
            problem: problemIds.includes(i.id),
            workers: rows.map((w) => ({
              role: w.role,
              id: w.id,
              name: w.name,
              // Rol ichidagi ulush (60% / 40%) — jurnal ulushi normallashtiriladi.
              share: Math.round((Number(w.share) / total(w.role)) * 100),
            })),
          };
        }),
      drivers,
    };
  }

  private view(c: QualityComplaint) {
    return {
      id: c.id,
      status: c.status,
      createdAt: c.createdAt,
      reason: c.reason,
      botRating: c.botRating,
      // Mijoz izohi buyurtmadan — kech yozilgan izoh ham ko'rinsin.
      botComment: c.order?.customerRatingComment ?? null,
      fromBot: c.fromBot,
      fromCall: c.fromCall,
      fromStaff: c.fromStaff,
      itemIds: c.itemIds ?? [],
      handoverSaidOk: c.handoverSaidOk,
      log: c.log,
      owner: c.owner ? { id: c.owner.id, fullName: c.owner.fullName } : null,
      resolution: c.resolution,
      resolutionNote: c.resolutionNote,
      resolvedAt: c.resolvedAt,
      order: c.order
        ? { id: c.order.id, orderNumber: c.order.orderNumber }
        : { id: c.orderId, orderNumber: null },
      customer: c.customer
        ? {
            id: c.customer.id,
            fullName: c.customer.fullName,
            phoneNumber: c.customer.phoneNumber,
          }
        : null,
    };
  }
}
