import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import {
  ATTENDANCE_LEAVE_MAX_DAYS,
  daysOf,
  firstChangedLeaveDay,
  returnDateOf,
  type LeaveRange,
} from '../../common/settings/attendance-leave';
import {
  addDays,
  isWorkDay,
  resolveAttendanceRules,
  resolveSchedule,
  workDateOf,
  type ResolvedSchedule,
} from '../../common/settings/attendance-rules';
import { AttendanceLeave } from '../../entities/attendance-leave.entity';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { PayrollService } from '../payroll/payroll.service';
import { AttendanceNotifier } from './attendance-notifier.service';
import type {
  CreateLeaveDto,
  LeavePreviewDto,
  SaveLeaveDto,
} from './dto/attendance-leave.dto';
import { loadLeaves } from './leave-days.query';

/** «05.01.2027» — xato matnlari uchun. */
const dateUz = (day: string) => day.split('-').reverse().join('.');

/**
 * Ta'til va sababli kunlarni OLDINDAN yozish (owner 2026-12-30).
 *
 * Himoyalar: o'ziga yozolmaydi, ikki ta'til kesishmaydi, ish haqi yopilgan
 * kunlarga tegilmaydi (varaqa o'zgarmas), kunlik haqi bor xodimda haq
 * savoli majburiy. Pul hisobi bu yerda EMAS — `PayrollService` shu
 * jadvalni o'zi o'qiydi (`leave-days.query.ts`).
 */
@Injectable()
export class AttendanceLeaveService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly payroll: PayrollService,
    private readonly domainAudit: DomainAuditService,
    private readonly notifier: AttendanceNotifier,
  ) {}

  private companyOf(actor: AuthUser): string {
    if (!actor.companyId) throw new ForbiddenException('Korxona topilmadi');
    return actor.companyId;
  }

  private async worker(companyId: string, id: string): Promise<User> {
    const user = await this.db
      .getRepository(User)
      .findOne({ where: { id, companyId } });
    if (!user) throw new NotFoundException('Xodim topilmadi');
    return user;
  }

  /** Yozish huquqi: rahbarga ta'til yozilmaydi, hech kim o'ziga yozmaydi. */
  private assertEditable(actor: AuthUser, user: User) {
    if (actor.userId === user.id) {
      throw new ForbiddenException(
        'O‘zingizga ta’til yoza olmaysiz, rahbarga murojaat qiling',
      );
    }
    if (user.role === UserRole.COMPANY_ADMIN) {
      throw new BadRequestException('Rahbardan davomat so‘ralmaydi');
    }
  }

  private async scheduleOf(user: User): Promise<ResolvedSchedule> {
    const company = await this.db.getRepository(Company).findOneOrFail({
      where: { id: user.companyId as string },
      select: ['id', 'attendanceRules'],
    });
    return resolveSchedule(
      resolveAttendanceRules(company.attendanceRules),
      user.attendanceSchedule,
    );
  }

  private assertRange(from: string, to: string) {
    for (const d of [from, to]) {
      // `2027-02-31` kabi yo'q sana.
      if (addDays(d, 0) !== d) throw new BadRequestException('Sana noto‘g‘ri');
    }
    if (to < from) {
      throw new BadRequestException(
        'Oxirgi kun birinchi kundan oldin bo‘lmaydi',
      );
    }
    if (daysOf(from, to).length > ATTENDANCE_LEAVE_MAX_DAYS) {
      throw new BadRequestException(
        `Bitta ta’til ${ATTENDANCE_LEAVE_MAX_DAYS} kundan oshmasin`,
      );
    }
  }

  private async assertNotSealed(
    companyId: string,
    before: LeaveRange | null,
    after: LeaveRange | null,
  ) {
    const changed = firstChangedLeaveDay(before, after);
    if (!changed) return;
    const sealed = await this.payroll.lastSealedDayKey(companyId);
    if (sealed && changed <= sealed) {
      throw new BadRequestException(
        `${dateUz(sealed)} gacha ish haqi yopilgan, o‘sha kunlarning ta’tili o‘zgarmaydi. Farqni mukofot yoki jarima bilan tuzating.`,
      );
    }
  }

  private async assertNoOverlap(
    m: EntityManager,
    companyId: string,
    userId: string,
    from: string,
    to: string,
    exceptId?: string,
  ) {
    const other = (await loadLeaves(m, companyId, from, to, [userId])).find(
      (l) => l.id !== exceptId,
    );
    if (other) {
      throw new BadRequestException(
        `Bu kunlarga allaqachon yozilgan: ${dateUz(other.fromDate)} – ${dateUz(other.toDate)}. O‘shani o‘zgartiring.`,
      );
    }
  }

  private range(l: AttendanceLeave): LeaveRange {
    return {
      kind: l.kind,
      fromDate: l.fromDate,
      toDate: l.toDate,
      paid: l.paid,
    };
  }

  /** Xodimning ta'tillari, yangisi tepada. Bekor qilinganlar chiqmaydi. */
  async list(actor: AuthUser, userId: string) {
    const companyId = this.companyOf(actor);
    const user = await this.worker(companyId, userId);
    const [rows, sealed, schedule] = await Promise.all([
      this.db.getRepository(AttendanceLeave).find({
        where: { companyId, userId, cancelledAt: IsNull() },
        order: { fromDate: 'DESC' },
        take: 50,
      }),
      this.payroll.lastSealedDayKey(companyId),
      this.scheduleOf(user),
    ]);
    const ranges = rows.map((r) => this.range(r));
    return {
      sealedThrough: sealed,
      today: workDateOf(new Date()),
      leaves: rows.map((l) => ({
        id: l.id,
        kind: l.kind,
        from: l.fromDate,
        to: l.toDate,
        days: daysOf(l.fromDate, l.toDate).length,
        paid: l.paid,
        note: l.note,
        returnsOn: returnDateOf(schedule, l.toDate, ranges),
        // Boshlanishi yopilgan oyda bo'lsa ham OXIRINI qisqartirish mumkin.
        editable: !sealed || l.toDate > sealed,
      })),
    };
  }

  /**
   * Oyna uchun natija: necha kun, qancha pul, qachon chiqadi. Summa faqat
   * rahbarga — menejer xodimning haqini ko'rmaydi.
   */
  async preview(actor: AuthUser, dto: LeavePreviewDto) {
    const companyId = this.companyOf(actor);
    const user = await this.worker(companyId, dto.userId);
    this.assertRange(dto.from, dto.to);
    const schedule = await this.scheduleOf(user);
    const current = dto.leaveId
      ? await this.live(this.db.manager, companyId, dto.leaveId, user.id)
      : null;
    const sum = async (from: string, to: string) => {
      const days = daysOf(from, to);
      const workDays = days.filter((d) => isWorkDay(schedule, d));
      const pay = await this.payroll.leavePay(user, days, workDays);
      return {
        days: days.length,
        workDays: workDays.length,
        basis: pay.basis,
        amount: actor.role === UserRole.COMPANY_ADMIN ? pay.amount : null,
      };
    };
    const [next, before, others] = await Promise.all([
      sum(dto.from, dto.to),
      current ? sum(current.fromDate, current.toDate) : null,
      loadLeaves(this.db.manager, companyId, dto.to, addDays(dto.to, 400), [
        user.id,
      ]),
    ]);
    return {
      ...next,
      before: before ? { days: before.days, amount: before.amount } : null,
      returnsOn: returnDateOf(
        schedule,
        dto.to,
        others.filter((l) => l.id !== dto.leaveId),
      ),
    };
  }

  private async live(
    m: EntityManager,
    companyId: string,
    id: string,
    userId?: string,
  ): Promise<AttendanceLeave> {
    const leave = await m.getRepository(AttendanceLeave).findOne({
      where: {
        id,
        companyId,
        cancelledAt: IsNull(),
        ...(userId ? { userId } : {}),
      },
    });
    if (!leave) throw new NotFoundException('Ta’til topilmadi');
    return leave;
  }

  /** Bir xodimga ikki kishi bir vaqtda yozsa — navbat bilan. */
  private locked<T>(userId: string, run: (m: EntityManager) => Promise<T>) {
    return this.db.transaction(async (m) => {
      await m.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        `attendance-leave:${userId}`,
      ]);
      return run(m);
    });
  }

  /** Kunlik haqi bor xodimda haq savoliga javob SHART; yo'q bo'lsa — `null`. */
  private async paidOf(user: User, dto: SaveLeaveDto): Promise<boolean | null> {
    const days = daysOf(dto.from, dto.to);
    const { basis } = await this.payroll.leavePay(user, days, days);
    if (basis === 'none') return null;
    if (typeof dto.paid !== 'boolean') {
      throw new BadRequestException(
        'Shu kunlarga haq to‘lanadimi yoki yo‘qmi, tanlang',
      );
    }
    return dto.paid;
  }

  async create(actor: AuthUser, dto: CreateLeaveDto) {
    const companyId = this.companyOf(actor);
    const user = await this.worker(companyId, dto.userId);
    this.assertEditable(actor, user);
    if (!user.isActive) {
      throw new BadRequestException('Xodim ishlamayapti, ta’til yozilmaydi');
    }
    this.assertRange(dto.from, dto.to);
    const next: LeaveRange = {
      kind: dto.kind,
      fromDate: dto.from,
      toDate: dto.to,
      paid: await this.paidOf(user, dto),
    };
    await this.assertNotSealed(companyId, null, next);
    const saved = await this.locked(user.id, async (m) => {
      await this.assertNoOverlap(m, companyId, user.id, dto.from, dto.to);
      return m.save(
        m.create(AttendanceLeave, {
          ...next,
          companyId,
          userId: user.id,
          note: dto.note?.trim() || null,
          createdById: actor.userId,
        }),
      );
    });
    await this.after(actor, user, 'set', null, saved);
    return this.list(actor, user.id);
  }

  async update(actor: AuthUser, id: string, dto: SaveLeaveDto) {
    const companyId = this.companyOf(actor);
    const found = await this.live(this.db.manager, companyId, id);
    const user = await this.worker(companyId, found.userId);
    this.assertEditable(actor, user);
    this.assertRange(dto.from, dto.to);
    const paid = await this.paidOf(user, dto);
    const { before, saved } = await this.locked(user.id, async (m) => {
      const leave = await this.live(m, companyId, id);
      const was = this.range(leave);
      const next: LeaveRange = {
        kind: dto.kind,
        fromDate: dto.from,
        toDate: dto.to,
        paid,
      };
      await this.assertNotSealed(companyId, was, next);
      await this.assertNoOverlap(m, companyId, user.id, dto.from, dto.to, id);
      Object.assign(leave, next, { note: dto.note?.trim() || null });
      return { before: was, saved: await m.save(leave) };
    });
    // Faqat izoh o'zgargan bo'lsa xodimga xabar shart emas.
    const same =
      before.kind === saved.kind &&
      firstChangedLeaveDay(before, this.range(saved)) === null;
    await this.after(actor, user, same ? null : 'changed', before, saved);
    return this.list(actor, user.id);
  }

  async cancel(actor: AuthUser, id: string) {
    const companyId = this.companyOf(actor);
    const found = await this.live(this.db.manager, companyId, id);
    const user = await this.worker(companyId, found.userId);
    this.assertEditable(actor, user);
    const saved = await this.locked(user.id, async (m) => {
      const leave = await this.live(m, companyId, id);
      await this.assertNotSealed(companyId, this.range(leave), null);
      leave.cancelledAt = new Date();
      leave.cancelledById = actor.userId;
      return m.save(leave);
    });
    await this.after(actor, user, 'cancelled', this.range(saved), saved);
    return this.list(actor, user.id);
  }

  /** Nazorat jurnali va xodimga xabar. Pulga tegadi — kim yozgani qoladi. */
  private async after(
    actor: AuthUser,
    user: User,
    change: 'set' | 'changed' | 'cancelled' | null,
    before: LeaveRange | null,
    leave: AttendanceLeave,
  ) {
    const companyId = leave.companyId;
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: companyId,
      action: DomainAuditAction.UPDATE,
      actor,
      note: 'attendance_leave',
      snapshot: {
        userId: user.id,
        fullName: user.fullName,
        before,
        after: change === 'cancelled' ? null : this.range(leave),
        reason: leave.note,
      },
      companyId,
    });
    if (!change) return;
    const [schedule, others] = await Promise.all([
      this.scheduleOf(user),
      loadLeaves(
        this.db.manager,
        companyId,
        leave.toDate,
        addDays(leave.toDate, 400),
        [user.id],
      ),
    ]);
    await this.notifier.leave(companyId, user, actor, change, {
      fromDate: leave.fromDate,
      toDate: leave.toDate,
      paid: leave.paid,
      days: daysOf(leave.fromDate, leave.toDate).length,
      returnsOn: returnDateOf(schedule, leave.toDate, others),
    });
  }
}
