import { loadPlaceAreaNames } from '../../common/utils/place-area-names.util';
import { pieceWorksSql } from '../../common/utils/service-addons.util';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, Not, Repository } from 'typeorm';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
import {
  ExpenseStatus,
  LossCaseOutcome,
  LossCaseStatus,
  OrderActivityType,
  OrderLifecycleStatus,
  StaffPenaltyType,
  UserRole,
} from '../../common/enums';
import { PayrollAdjustmentType } from '../../entities/payroll-adjustment.entity';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { TenantService } from '../../common/services/tenant.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { rolesForManualPenalty } from '../../common/settings/penalty-types';
import {
  LossListQueryDto,
  LossListSection,
  ReopenLossCaseDto,
  ResolveLossCaseDto,
} from './dto/losses.dto';
import { LossCaseService } from './loss-case.service';

/**
 * Ishning O'ZIDAN chiqmaydigan natijalar.
 *
 * «Topildi» buyumni oqimga qaytaradi, «xato yozuv» esa uni bekor qiladi —
 * ikkalasi ham BUYUMNI o'zgartiradi, ya'ni haqiqat manbai buyum amallari
 * (`/orders/items/:id/found`, `/orders/items/:id/cancel`). Ular ishni
 * o'zi yopadi. Bu yerda ularga ruxsat berilsa, ish «topildi» bo'lib
 * yopilar-u, gilam tizimda hamon yo'qolgan bo'lib turardi.
 */
const ITEM_DRIVEN_OUTCOMES = [
  LossCaseOutcome.FOUND,
  LossCaseOutcome.ENTRY_ERROR,
];

/**
 * Tovon / jarimani kim yoza oladi — `ExpensesController.create` va
 * `PayrollController.recordAdjustment` dagi rollar bilan BIR XIL. Bu ishni
 * menejer ham yuritishi mumkin (`LOSS_RESOLVE`), lekin pul yozuvi unga yopiq:
 * ilgari tugmalar chiqib, bosilganda «ruxsat yo'q» derdi.
 */
const MONEY_WRITERS: readonly UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.CASHIER,
];

/** Qo'lda yopilgan — qayta ochish mumkin bo'lgan natijalar. */
const REOPENABLE_OUTCOMES = [
  LossCaseOutcome.COMPENSATED,
  LossCaseOutcome.WRITTEN_OFF,
];

/**
 * Oxirgi jismoniy o'tish — yetkazish REJASI chiqarilgan.
 *
 * `packaged|pending_storage|in_storage` → `ready_for_delivery` faqat
 * operatorning rejalashtirishi: gilam hali javonda, operator uni
 * ko'rmaydi. Shu o'tishni «oxirgi ko'rilgan» deb olish xato.
 */
const LAST_SEEN_LOG_WHERE = `l.order_item_id = c.order_item_id
        AND l.created_at <= c.opened_at
        AND l.to_status IS NOT NULL
        AND l.activity_type::text = '${OrderActivityType.ITEM_STATUS_CHANGED}'
        AND NOT (
          l.to_status::text = 'ready_for_delivery'
          AND l.from_status::text IN ('packaged', 'pending_storage', 'in_storage')
        )`;

/** Odam bekor qilgan buyurtma «Topildi» da qayta ochilmaydi (`markItemFound`). */
const ORDER_CANCELLED_BY_STAFF = `(o.status = 'cancelled'
  AND (o.cancelled_by_id IS NOT NULL OR o.cancel_reason_category IS NOT NULL))`;

interface LossRow {
  case_id: string;
  status: LossCaseStatus;
  kind: string;
  outcome: LossCaseOutcome | null;
  reason: string | null;
  conclusion: string | null;
  from_status: string | null;
  opened_at: Date;
  due_at: Date | null;
  closed_at: Date | null;
  last_seen_at: Date | null;
  last_seen_by_name: string | null;
  last_seen_by_role: string | null;
  last_seen_status: string | null;
  opened_by_name: string | null;
  opened_by_role: string | null;
  closed_by_name: string | null;
  order_status: string;
  order_cancelled_by_staff: boolean;
  item_id: string;
  short_id: string;
  item_status: string;
  service_name: string | null;
  item_amount: string | null;
  order_id: string;
  order_number: number;
  customer_name: string | null;
  customer_phone: string | null;
  compensated: string;
  penalty: string;
  /** Tafsilot uchun — ro'yxatda bo'sh qolishi mumkin. */
  item_width?: string | null;
  item_length?: string | null;
  item_area?: string | null;
  item_quantity?: string | null;
  item_unit_price?: string | null;
  item_unit_type?: string | null;
  item_rack_number?: string | null;
  item_drying_location?: string | null;
  item_intake_area_id?: string | null;
  item_drying_area_id?: string | null;
  item_rack_area_id?: string | null;
  order_warehouse_location?: string | null;
  order_intake_location?: string | null;
}

/**
 * YO'QOTISH ISHLARI — «hozir nima hal qilinmagan?» degan savolning ish joyi.
 *
 * Hisobotdan (`Hisobotlar → Moliya → Yo'qotishlar`) ATAYLAB alohida: u
 * «davr ichida qancha turdi?» degan savolga javob beradi, bu yerda esa
 * ochiq ishlar bilan ishlanadi. Bu — `/orders` (registr) va `/tasks` (ish
 * joyi) ajratmasi bilan bir xil mantiq, dublikat emas.
 */
@Injectable()
export class LossesService {
  constructor(
    @InjectRepository(OrderItemLossCase)
    private readonly caseRepo: Repository<OrderItemLossCase>,
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly lossCases: LossCaseService,
    private readonly permissions: CompanyPermissionsService,
  ) {}

  /**
   * Pul ISHGA bog'lanadi (`loss_case_id`), buyumga emas: buyum topilib yana
   * yo'qolsa ikkita ish bo'ladi va qaysi tovon qaysinikiligi faqat shu
   * ustundan bilinadi. Rad etilgan chiqim hisobga kirmaydi.
   */
  private readonly compensationSql = `(SELECT COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)
      FROM expenses e
      WHERE e.loss_case_id = c.id AND e.status != '${ExpenseStatus.REJECTED}')`;

  private readonly penaltySql = `(SELECT COALESCE(SUM(CAST(a.amount AS DECIMAL)), 0)
      FROM payroll_adjustments a
      WHERE a.loss_case_id = c.id AND a.type = '${PayrollAdjustmentType.PENALTY}'
        AND a.cancelled_at IS NULL)`;

  /**
   * BUYUM OXIRGI MARTA JISMONAN ISHLANGAN — «qayerdan izlashni boshlash».
   *
   * Yo'qolish PAYTI tizimda yo'q. Lekin oraliq bor: oxirgi jismoniy
   * o'tish (`opened_at` gacha) va belgilangan payt. Rejalashtirish
   * chiqarilgani — `LAST_SEEN_LOG_WHERE`.
   */
  private readonly lastSeenSql = `(SELECT l.created_at FROM order_activity_logs l
      WHERE ${LAST_SEEN_LOG_WHERE}
      ORDER BY l.created_at DESC
      LIMIT 1)`;

  private readonly lastSeenBySql = `(SELECT u.full_name FROM order_activity_logs l
      LEFT JOIN users u ON u.id = l.performed_by_id
      WHERE ${LAST_SEEN_LOG_WHERE}
      ORDER BY l.created_at DESC
      LIMIT 1)`;

  private readonly lastSeenByRoleSql = `(SELECT COALESCE(l.performed_by_role::text, u.role::text) FROM order_activity_logs l
      LEFT JOIN users u ON u.id = l.performed_by_id
      WHERE ${LAST_SEEN_LOG_WHERE}
      ORDER BY l.created_at DESC
      LIMIT 1)`;

  private readonly lastSeenStatusSql = `(SELECT l.to_status::text FROM order_activity_logs l
      WHERE ${LAST_SEEN_LOG_WHERE}
      ORDER BY l.created_at DESC
      LIMIT 1)`;

  private baseQuery(companyId: string) {
    return this.caseRepo
      .createQueryBuilder('c')
      .innerJoin('c.orderItem', 'i')
      .innerJoin('c.order', 'o')
      .leftJoin('o.customer', 'cu')
      .leftJoin('i.service', 's')
      .leftJoin('c.openedBy', 'ob')
      .leftJoin('c.closedBy', 'cb')
      .where('c.company_id = :companyId', { companyId });
  }

  /**
   * Yo'qolgan buyum jarimasi (`lost_item`) faqat jismoniy ish rollariga
   * yoziladi — operator/kassir/rahbar selectda chiqmasin, aks holda
   * saqlash «tur mos emas» deb yiqilardi.
   */
  async staffOptions() {
    const companyId = this.tenantService.requireCompanyId();
    const roles = rolesForManualPenalty(StaffPenaltyType.LOST_ITEM);
    if (roles.length === 0) return [];
    const rows = await this.dataSource.query<
      { id: string; full_name: string; role: string }[]
    >(
      // role — Postgres enum; text[] bilan solishtirish uchun cast shart,
      // aks holda so'rov bo'sh qaytardi yoki tip xatosi berardi.
      `SELECT u.id, u.full_name, u.role::text AS role
         FROM users u
        WHERE u.company_id = $1
          AND u.is_active = true
          AND u.role::text = ANY($2::text[])
        ORDER BY u.full_name ASC`,
      [companyId, roles],
    );
    return rows.map((r) => ({
      id: r.id,
      fullName: r.full_name,
      role: r.role,
    }));
  }

  async list(query: LossListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const section = query.section ?? LossListSection.OPEN;

    const qb = this.baseQuery(companyId).select([
      'c.id AS case_id',
      'c.status AS status',
      'c.kind AS kind',
      'c.outcome AS outcome',
      'c.reason AS reason',
      'c.conclusion AS conclusion',
      'c.from_status AS from_status',
      'c.opened_at AS opened_at',
      'c.due_at AS due_at',
      'c.closed_at AS closed_at',
      'ob.full_name AS opened_by_name',
      'ob.role AS opened_by_role',
      'cb.full_name AS closed_by_name',
      'i.id AS item_id',
      'i.short_id AS short_id',
      'i.item_status AS item_status',
      's.name AS service_name',
      'o.id AS order_id',
      'o.order_number AS order_number',
      'o.status AS order_status',
      'cu.full_name AS customer_name',
      'cu.phone_number AS customer_phone',
    ]);
    qb.addSelect(ORDER_CANCELLED_BY_STAFF, 'order_cancelled_by_staff');

    // Buyum summasi — tovon kelishilayotganda «bu gilam qancha turardi?»
    // degan savol turadi, shuning uchun ro'yxatda ko'rinadi.
    qb.addSelect(
      `(CASE WHEN s.unit_type IN ('sq_meter','kg') THEN COALESCE(i.area, 0) ELSE i.quantity END
        * COALESCE(i.unit_price, 0) + ${pieceWorksSql()})`,
      'item_amount',
    );
    qb.addSelect(this.compensationSql, 'compensated');
    qb.addSelect(this.penaltySql, 'penalty');
    qb.addSelect(this.lastSeenSql, 'last_seen_at');
    qb.addSelect(this.lastSeenBySql, 'last_seen_by_name');
    qb.addSelect(this.lastSeenByRoleSql, 'last_seen_by_role');
    qb.addSelect(this.lastSeenStatusSql, 'last_seen_status');

    this.applySection(qb, section);

    if (query.outcome) {
      qb.andWhere('c.outcome = :outcome', { outcome: query.outcome });
    }

    const range = resolveDateRange(query);
    if (range) {
      qb.andWhere('c.opened_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      });
    }

    const search = query.search?.trim();
    if (search) {
      const pattern = `%${search}%`;
      const asNumber = Number(search.replace(/\D/g, ''));
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('i.short_id ILIKE :pattern', { pattern })
            .orWhere('cu.full_name ILIKE :pattern', { pattern })
            .orWhere('s.name ILIKE :pattern', { pattern });
          if (!Number.isNaN(asNumber) && asNumber > 0) {
            sub.orWhere('o.order_number = :orderNumber', {
              orderNumber: asNumber,
            });
          }
        }),
      );
    }

    // Ochiq ro'yxat — ENG ESKISI TEPADA: 9 kundan beri osilib turgan ish
    // bugungisidan pastda qolmasligi kerak. Arxivda esa yangi yopilgani
    // tepada (u yerda ish tartibining ma'nosi yo'q).
    if (section === LossListSection.CLOSED) {
      qb.orderBy('c.closed_at', 'DESC');
    } else {
      qb.orderBy('c.opened_at', 'ASC');
    }

    const rows = await qb.getRawMany<LossRow>();
    return { items: rows.map((r) => this.mapRow(r)) };
  }

  /**
   * Bo'lim sonlari — filtrlardan MUSTAQIL (ombor sahifasidagi qoida bilan
   * bir xil): bo'limni almashtirish ikkinchisining sonini o'zgartirmasin.
   * `overdue` — menyu badge'idagi qizil signal manbai.
   */
  async counts() {
    const companyId = this.tenantService.requireCompanyId();
    const row = await this.caseRepo
      .createQueryBuilder('c')
      .select(
        `COUNT(*) FILTER (WHERE c.status <> '${LossCaseStatus.RESOLVED}')`,
        'open',
      )
      .addSelect(
        `COUNT(*) FILTER (WHERE c.status <> '${LossCaseStatus.RESOLVED}'
           AND c.due_at IS NOT NULL AND c.due_at < now())`,
        'overdue',
      )
      .addSelect(
        `COUNT(*) FILTER (WHERE c.status = '${LossCaseStatus.RESOLVED}')`,
        'closed',
      )
      .where('c.company_id = :companyId', { companyId })
      .getRawOne<{
        open: string;
        overdue: string;
        closed: string;
      }>();

    return {
      open: Number(row?.open ?? 0),
      overdue: Number(row?.overdue ?? 0),
      closed: Number(row?.closed ?? 0),
    };
  }

  /** Bitta ish: qator + buyum konteksti + pul yozuvlari. */
  async detail(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const [approvesExpense, removesItem] = await Promise.all(
      [COMPANY_ACTIONS.EXPENSE_APPROVE, COMPANY_ACTIONS.ORDER_ITEM_REMOVE].map(
        (action) =>
          this.permissions.can(companyId, user.userId, user.role, action),
      ),
    );
    const row = await this.baseQuery(companyId)
      .andWhere('c.id = :id', { id })
      .select([
        'c.id AS case_id',
        'c.status AS status',
        'c.kind AS kind',
        'c.outcome AS outcome',
        'c.reason AS reason',
        'c.conclusion AS conclusion',
        'c.from_status AS from_status',
        'c.opened_at AS opened_at',
        'c.due_at AS due_at',
        'c.closed_at AS closed_at',
        'ob.full_name AS opened_by_name',
        'ob.role AS opened_by_role',
        'cb.full_name AS closed_by_name',
        'i.id AS item_id',
        'i.short_id AS short_id',
        'i.item_status AS item_status',
        'i.width AS item_width',
        'i.length AS item_length',
        'i.area AS item_area',
        'i.quantity AS item_quantity',
        'i.unit_price AS item_unit_price',
        'i.rack_number AS item_rack_number',
        'i.drying_location AS item_drying_location',
        'i.intake_area_id AS item_intake_area_id',
        'i.drying_area_id AS item_drying_area_id',
        'i.rack_area_id AS item_rack_area_id',
        's.name AS service_name',
        's.unit_type AS item_unit_type',
        'o.id AS order_id',
        'o.order_number AS order_number',
        'o.status AS order_status',
        'o.warehouse_location AS order_warehouse_location',
        'COALESCE(i.intake_location, o.intake_location) AS order_intake_location',
        'cu.full_name AS customer_name',
        'cu.phone_number AS customer_phone',
      ])
      .addSelect(
        `(CASE WHEN s.unit_type IN ('sq_meter','kg') THEN COALESCE(i.area, 0) ELSE i.quantity END
          * COALESCE(i.unit_price, 0) + ${pieceWorksSql()})`,
        'item_amount',
      )
      .addSelect(ORDER_CANCELLED_BY_STAFF, 'order_cancelled_by_staff')
      .addSelect(this.compensationSql, 'compensated')
      .addSelect(this.penaltySql, 'penalty')
      .addSelect(this.lastSeenSql, 'last_seen_at')
      .addSelect(this.lastSeenBySql, 'last_seen_by_name')
      .addSelect(this.lastSeenByRoleSql, 'last_seen_by_role')
      .addSelect(this.lastSeenStatusSql, 'last_seen_status')
      .getRawOne<LossRow>();

    if (!row) throw new NotFoundException('Bunday ish topilmadi');

    const [expenses, penalties, historyRows] = await Promise.all([
      this.dataSource.query<
        {
          id: string;
          amount: string;
          status: string;
          note: string | null;
          spent_at: Date;
          category: string;
          paid_by: string | null;
          payer_id: string | null;
          payer_name: string | null;
          receipt_url: string | null;
          reimbursed_amount: string | null;
          created_by_id: string | null;
          created_by: string | null;
        }[]
      >(
        `SELECT e.id, e.amount, e.status, e.note, e.spent_at,
                e.category, e.paid_by, e.payer_id, e.receipt_url,
                e.reimbursed_amount, e.created_by_id,
                u.full_name AS created_by, p.full_name AS payer_name
           FROM expenses e
           LEFT JOIN users u ON u.id = e.created_by_id
           LEFT JOIN users p ON p.id = e.payer_id
          WHERE e.loss_case_id = $1
          ORDER BY e.spent_at DESC`,
        [id],
      ),
      this.dataSource.query<
        {
          id: string;
          amount: string;
          note: string | null;
          recorded_at: Date;
          worker_name: string | null;
          recorded_by: string | null;
        }[]
      >(
        `SELECT a.id, a.amount, a.note, a.recorded_at,
                w.full_name AS worker_name, r.full_name AS recorded_by
           FROM payroll_adjustments a
           LEFT JOIN users w ON w.id = a.worker_id
           LEFT JOIN users r ON r.id = a.recorded_by_id
          WHERE a.loss_case_id = $1 AND a.type = '${PayrollAdjustmentType.PENALTY}'
            AND a.cancelled_at IS NULL
          ORDER BY a.recorded_at DESC`,
        [id],
      ),
      // Yopish/qayta ochish — qatordagi outcome tozalansa ham iz QOLSIN.
      // lossCaseId metadata'da (yangi yozuvlar); eski yozuvlar uchun
      // opened_at dan boshlab buyum bo'yicha filtr.
      this.dataSource.query<
        {
          id: string;
          activity_type: string;
          created_at: Date;
          metadata: Record<string, unknown> | null;
          actor_name: string | null;
          actor_role: string | null;
        }[]
      >(
        `SELECT l.id, l.activity_type::text AS activity_type, l.created_at,
                l.metadata, u.full_name AS actor_name,
                COALESCE(l.performed_by_role::text, u.role::text) AS actor_role
           FROM order_activity_logs l
           LEFT JOIN users u ON u.id = l.performed_by_id
          WHERE l.company_id = $1
            AND l.order_item_id = $2
            AND l.created_at >= $3
            AND l.activity_type::text IN (
              '${OrderActivityType.LOSS_CASE_RESOLVED}',
              '${OrderActivityType.LOSS_CASE_REOPENED}',
              '${OrderActivityType.ORDER_ITEM_FOUND}',
              '${OrderActivityType.ORDER_ITEM_CANCELLED}'
            )
            AND (
              l.metadata->>'lossCaseId' = $4
              -- Eski yozuvda ish id'si yo'q; buyum amalida esa u SHART:
              -- keyingi topilish boshqa ishniki bo'lishi mumkin.
              OR (l.metadata->>'lossCaseId' IS NULL
                  AND l.activity_type::text LIKE 'loss_case_%')
            )
          ORDER BY l.created_at ASC`,
        [companyId, row.item_id, row.opened_at, id],
      ),
    ]);

    const mapped = this.mapRow(row);
    // Ish ochiq — to'liq tahrir. «Topildi» va «xato yozuv» — noto'g'ri yozuvni
    // TOZALASH: buyum qaytdi (yoki umuman bo'lmagan), jarima xodimda qolmasin.
    const open = row.status !== LossCaseStatus.RESOLVED;
    const moneyEditable =
      open ||
      (!!row.outcome && ITEM_DRIVEN_OUTCOMES.includes(row.outcome));
    const writesMoney = MONEY_WRITERS.includes(user.role);
    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      companyId,
    );
    return {
      ...mapped,
      /** Shu odam nima qila oladi — qaror serverda, ekran faqat ko'rsatadi. */
      canWriteMoney: open && writesMoney,
      canMarkMistake:
        open &&
        removesItem &&
        (row.item_status as OrderLifecycleStatus) === OrderLifecycleStatus.LOST,
      // Izlashda buyumga sakrash shart bo'lmasin: o'lchov va oxirgi
      // joylar shu yerda. Sex jamoasi / seanslar — buyum sahifasida.
      item: {
        width: row.item_width ?? null,
        length: row.item_length ?? null,
        area: row.item_area ?? null,
        quantity:
          row.item_quantity == null || row.item_quantity === ''
            ? null
            : Number(row.item_quantity),
        unitType: row.item_unit_type ?? null,
        unitPrice:
          row.item_unit_price == null
            ? null
            : Number(row.item_unit_price).toFixed(2),
        rackNumber: row.item_rack_number ?? null,
        dryingLocation: row.item_drying_location ?? null,
        warehouseLocation: row.order_warehouse_location ?? null,
        intakeLocation: row.order_intake_location ?? null,
        ...areaNames({
          intakeAreaId: row.item_intake_area_id,
          dryingAreaId: row.item_drying_area_id,
          rackAreaId: row.item_rack_area_id,
        }),
        amount: mapped.itemAmount,
      },
      history: historyRows.map((h) => {
        const meta = h.metadata ?? {};
        const type =
          h.activity_type === OrderActivityType.LOSS_CASE_REOPENED
            ? ('reopened' as const)
            : ('resolved' as const);
        const itemOutcome =
          h.activity_type === OrderActivityType.ORDER_ITEM_FOUND
            ? LossCaseOutcome.FOUND
            : h.activity_type === OrderActivityType.ORDER_ITEM_CANCELLED
              ? LossCaseOutcome.ENTRY_ERROR
              : null;
        if (itemOutcome) {
          return {
            id: h.id,
            type,
            at: h.created_at,
            actorName: h.actor_name,
            actorRole: h.actor_role,
            outcome: itemOutcome as string,
            conclusion: (meta.reason as string | undefined) ?? null,
            reason: null,
          };
        }
        return {
          id: h.id,
          type,
          at: h.created_at,
          actorName: h.actor_name,
          actorRole: h.actor_role,
          outcome:
            type === 'resolved'
              ? ((meta.outcome as string | undefined) ?? null)
              : ((meta.previousOutcome as string | undefined) ?? null),
          conclusion:
            type === 'resolved'
              ? ((meta.conclusion as string | undefined) ?? null)
              : ((meta.previousConclusion as string | undefined) ?? null),
          reason:
            type === 'reopened'
              ? ((meta.reason as string | undefined) ?? null)
              : null,
        };
      }),
      compensations: expenses.map((e) => ({
        id: e.id,
        amount: Number(e.amount).toFixed(2),
        status: e.status,
        note: e.note,
        spentAt: e.spent_at,
        category: e.category,
        paidBy: e.paid_by ?? 'company_cash',
        payerId: e.payer_id,
        payerName: e.payer_name,
        receiptUrl: e.receipt_url,
        createdByName: e.created_by,
        // Qoida `ExpensesService.assertCanModify` / `remove` bilan bir xil.
        canModify:
          moneyEditable &&
          writesMoney &&
          Number(e.reimbursed_amount ?? 0) <= 0 &&
          (approvesExpense ||
            (e.created_by_id === user.userId &&
              (e.status as ExpenseStatus) !== ExpenseStatus.APPROVED)),
      })),
      penalties: penalties.map((p) => ({
        id: p.id,
        amount: Number(p.amount).toFixed(2),
        note: p.note,
        recordedAt: p.recorded_at,
        workerName: p.worker_name,
        recordedByName: p.recorded_by,
        // Bekor qilish — faqat rahbar (`PayrollController.cancelAdjustment`).
        canModify: moneyEditable && user.role === UserRole.COMPANY_ADMIN,
      })),
    };
  }

  /**
   * Ishni YOPISH — natija va xulosa MAJBURIY, pul esa hech qachon emas.
   *
   * Ilgari «hal qilingan» degan tushuncha puldan hisoblanardi va shu
   * sababdan «tekshirildi, hech kim aybdor emas, zararga yozildi» degan
   * to'liq qarorni «hali hech kim qaramagan» dan ajratib bo'lmasdi.
   */
  async resolve(id: string, dto: ResolveLossCaseDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const found = await this.requireOpenCase(companyId, id);

    if (ITEM_DRIVEN_OUTCOMES.includes(dto.outcome)) {
      throw new BadRequestException(
        'Bu natija buyum amallari orqali qo‘yiladi: «Topildi» yoki «Xato yozuv edi».',
      );
    }

    const conclusion = dto.conclusion.trim();
    if (!conclusion) {
      throw new BadRequestException('Xulosa majburiy');
    }

    found.status = LossCaseStatus.RESOLVED;
    found.outcome = dto.outcome;
    found.conclusion = conclusion;
    found.closedAt = new Date();
    found.closedById = user.userId;
    await this.caseRepo.save(found);

    await this.activityLogService.log({
      orderId: found.orderId,
      activityType: OrderActivityType.LOSS_CASE_RESOLVED,
      orderItemId: found.orderItemId,
      shortId: found.orderItem?.shortId ?? null,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        lossCaseId: found.id,
        outcome: dto.outcome,
        conclusion,
      },
    });

    return this.detail(id, user);
  }

  /**
   * Qo'lda yopilgan ishni QAYTA OCHISH.
   *
   * Tovon/jarima yozuvlari O'CHMAYDI — faqat yana tahrirlash mumkin
   * bo'ladi. Eski natija/xulosa jurnalda qoladi (`metadata`) va tafsilot
   * `history` orqali shu sahifada ham ko'rinadi.
   */
  async reopen(id: string, dto: ReopenLossCaseDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const found = await this.caseRepo.findOne({
      where: { id, companyId },
      relations: ['orderItem'],
    });
    if (!found) throw new NotFoundException('Bunday ish topilmadi');
    if (found.status !== LossCaseStatus.RESOLVED) {
      throw new BadRequestException('Ish allaqachon ochiq');
    }
    if (
      !found.outcome ||
      !REOPENABLE_OUTCOMES.includes(found.outcome)
    ) {
      throw new BadRequestException(
        'Bu ishni qayta ochib bo‘lmaydi — «Topildi» yoki «xato yozuv» buyum amallari orqali yopilgan.',
      );
    }

    const reason = dto.reason.trim();
    if (!reason) {
      throw new BadRequestException('Sabab majburiy');
    }

    // Boshqa OCHIQ ish bo'lmasin — unique indeks (`uq_loss_cases_open_item`)
    // bor; lekin xabar aniqroq bo'lsin.
    const otherOpen = await this.caseRepo.findOne({
      where: {
        companyId,
        orderItemId: found.orderItemId,
        status: Not(LossCaseStatus.RESOLVED),
        id: Not(found.id),
      },
    });
    if (otherOpen) {
      throw new BadRequestException(
        'Bu buyum bo‘yicha allaqachon ochiq ish bor',
      );
    }

    const previousOutcome = found.outcome;
    const previousConclusion = found.conclusion;
    const previousClosedAt = found.closedAt;
    const now = new Date();

    await this.dataSource.transaction(async (manager) => {
      const dueAt = await this.lossCases.computeDueAt(manager, companyId, now);
      found.status = LossCaseStatus.OPEN;
      found.outcome = null;
      found.conclusion = null;
      found.closedAt = null;
      found.closedById = null;
      found.dueAt = dueAt;
      found.lastReminderAt = null;
      await manager.save(found);

      await this.activityLogService.log(
        {
          orderId: found.orderId,
          activityType: OrderActivityType.LOSS_CASE_REOPENED,
          orderItemId: found.orderItemId,
          shortId: found.orderItem?.shortId ?? null,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            lossCaseId: found.id,
            reason,
            previousOutcome,
            previousConclusion,
            previousClosedAt,
          },
        },
        manager,
      );
    });

    return this.detail(id, user);
  }

  private async requireOpenCase(companyId: string, id: string) {
    const found = await this.caseRepo.findOne({
      where: { id, companyId },
      relations: ['orderItem'],
    });
    if (!found) throw new NotFoundException('Bunday ish topilmadi');
    if (found.status === LossCaseStatus.RESOLVED) {
      throw new BadRequestException('Bu ish allaqachon yopilgan');
    }
    return found;
  }

  private applySection(
    qb: ReturnType<LossesService['baseQuery']>,
    section: LossListSection,
  ) {
    if (section === LossListSection.OPEN) {
      qb.andWhere('c.status <> :resolved', {
        resolved: LossCaseStatus.RESOLVED,
      });
    } else if (section === LossListSection.CLOSED) {
      qb.andWhere('c.status = :resolved', {
        resolved: LossCaseStatus.RESOLVED,
      });
    }
  }

  private mapRow(r: LossRow) {
    const compensated = Number(r.compensated ?? 0);
    const penalty = Number(r.penalty ?? 0);
    const open = r.status !== LossCaseStatus.RESOLVED;
    return {
      id: r.case_id,
      status: r.status,
      kind: r.kind,
      outcome: r.outcome,
      reason: r.reason,
      conclusion: r.conclusion,
      fromStatus: r.from_status,
      openedAt: r.opened_at,
      dueAt: r.due_at,
      closedAt: r.closed_at,
      // Muddat faqat OCHIQ ishda ma'noga ega — yopilgani kechikkan bo'lib
      // qolib ketmasin.
      overdue: open && !!r.due_at && new Date(r.due_at).getTime() < Date.now(),
      // Yo'qolish ORALIG'I: oxirgi JISMONIY o'tishdan belgilangan
      // paytgacha. Yetkazish rejalashtirish sanamaydi. Jurnali yo'q
      // eski buyumda bo'sh — taxmin qilinmaydi.
      lastSeenAt: r.last_seen_at,
      lastSeenByName: r.last_seen_by_name,
      lastSeenByRole: r.last_seen_by_role,
      lastSeenStatus: r.last_seen_status,
      openedByName: r.opened_by_name,
      openedByRole: r.opened_by_role,
      closedByName: r.closed_by_name,
      itemId: r.item_id,
      shortId: r.short_id,
      itemStatus: r.item_status,
      serviceName: r.service_name,
      itemAmount: Number(r.item_amount ?? 0).toFixed(2),
      orderId: r.order_id,
      orderNumber: r.order_number,
      orderStatus: r.order_status,
      orderCancelledByStaff: r.order_cancelled_by_staff,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      compensatedAmount: compensated.toFixed(2),
      penaltyAmount: penalty.toFixed(2),
      // Sof zarar: mijozga to'langan minus xodimdan undirilgan.
      netLoss: (compensated - penalty).toFixed(2),
      // Faqat qo'lda yopilgan natijalar — «Topildi»/«xato yozuv» emas.
      canReopen:
        !open &&
        !!r.outcome &&
        REOPENABLE_OUTCOMES.includes(r.outcome),
    };
  }

}
