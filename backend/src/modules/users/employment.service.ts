import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { EmploymentPeriod } from '../../entities/employment-period.entity';
import { User } from '../../entities/user.entity';
import { TenantService } from '../../common/services/tenant.service';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import {
  SecurityAuditEvent,
  SessionRevokeReason,
  UserRole,
} from '../../common/enums';
import { SessionsService } from '../auth/sessions.service';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import {
  firstChangedDay,
  openSpan,
  sortSpans,
  toDayKey,
  validateSpans,
  type EmploymentSpan,
} from '../payroll/employment';
import { PayrollService } from '../payroll/payroll.service';
import {
  RehireDto,
  TerminateEmploymentDto,
  UpdateEmploymentPeriodDto,
} from './dto/employment.dto';

/**
 * Xodimning ISH DAVRLARI — ishga kirish, ishdan bo'shatish, qayta ishga
 * olish va sanani tuzatish. Asosiy maosh faqat shu davrlar ichidagi
 * kunlar uchun hisoblanadi (`payroll/employment.ts`).
 *
 * «Bloklash» (`users.is_active`) bundan ALOHIDA: u faqat kirishni yopadi.
 * Ilgari ikkalasi bitta tugmada edi — vaqtincha bloklangan xodimning
 * oyligi to'xtar, qayta faollashtirilganda esa oradagi kunlar orqaga
 * qarab to'lanardi.
 *
 * Har o'zgarishda ikki himoya:
 *  1. davrlar KESISHMAYDI (`validateSpans`) — bir kun ikki marta to'lanmasin;
 *  2. MUHRLANGAN oy kunlariga tegilmaydi (`firstChangedDay`) — varaqa
 *     o'zgarmas, jonli hisob esa unga tayanadi. Tuzatish — mukofot/jarima.
 */
@Injectable()
export class EmploymentService {
  constructor(
    @InjectRepository(EmploymentPeriod)
    private readonly periodRepo: Repository<EmploymentPeriod>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly securityAudit: SecurityAuditService,
    private readonly payrollService: PayrollService,
    private readonly sessions: SessionsService,
  ) {}

  private today(): string {
    return businessDayKeyOf(new Date());
  }

  private toSpan(p: EmploymentPeriod): EmploymentSpan {
    return {
      startedOn: toDayKey(p.startedOn),
      endedOn: p.endedOn ? toDayKey(p.endedOn) : null,
    };
  }

  private async requireWorker(workerId: string): Promise<User> {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker || worker.role === UserRole.SUPER_ADMIN) {
      throw new NotFoundException('Xodim topilmadi');
    }
    return worker;
  }

  private async periodsOf(
    worker: User,
    manager?: EntityManager,
  ): Promise<EmploymentPeriod[]> {
    const repo = manager ? manager.getRepository(EmploymentPeriod) : this.periodRepo;
    let rows = await repo.find({
      where: { companyId: worker.companyId, workerId: worker.id },
      relations: ['endedBy'],
    });
    // Davri yo'q xodim (korxona ochilganda yaratilgan rahbar, seed) —
    // qo'shilgan kundan ochiq davr. Hisob-kitob ham xuddi shunday o'qiydi
    // (`PayrollService.spansOf`), bu yerda u faqat bazaga yoziladi, toki
    // ekran va tahrir unga tayana olsin.
    if (rows.length === 0) {
      rows = [
        await repo.save(
          repo.create({
            companyId: worker.companyId,
            workerId: worker.id,
            startedOn: businessDayKeyOf(worker.createdAt),
            endedOn: null,
          }),
        ),
      ];
    }
    return sortSpans(
      rows.map((r) => Object.assign(r, this.toSpan(r))),
    );
  }

  /**
   * Oxirgi muhrlangan kun — bundan oldingi kunlarga tegib bo'lmaydi.
   * Guruhlar bo'yicha ENG KECHI olinadi: qaysi guruhda bo'lmasin, o'sha
   * kun varaqaga tushgan bo'lishi mumkin.
   */
  private async sealedThrough(): Promise<string | null> {
    return this.payrollService.lastSealedDayKey(
      this.tenantService.requireCompanyId(),
    );
  }

  private async assertChange(
    before: EmploymentSpan[],
    after: EmploymentSpan[],
  ): Promise<void> {
    const invalid = validateSpans(after);
    if (invalid) throw new BadRequestException(invalid);
    const changed = firstChangedDay(before, after);
    if (!changed) return;
    const sealed = await this.sealedThrough();
    if (sealed && changed <= sealed) {
      throw new BadRequestException(
        `${sealed} gacha bo'lgan oylar muhrlangan — o'sha kunlarga ish davri ` +
          "o'zgarmaydi. Farqni mukofot yoki jarima bilan tuzating.",
      );
    }
  }

  /** Ekran uchun: davrlar (yangisi tepada) + muhrlangan chegara. */
  async list(workerId: string) {
    const worker = await this.requireWorker(workerId);
    const periods = await this.periodsOf(worker);
    return {
      workerId: worker.id,
      employed: openSpan(periods) !== null,
      sealedThrough: await this.sealedThrough(),
      periods: [...periods].reverse().map((p) => ({
        id: p.id,
        startedOn: p.startedOn,
        endedOn: p.endedOn,
        endReason: p.endReason,
        endedByName: p.endedBy?.fullName ?? null,
      })),
    };
  }

  /** Yangi xodim — ishga kirgan kundan ochiq davr (`UsersService.create`). */
  async openInitial(
    worker: User,
    startedOn: string | undefined,
    manager: EntityManager,
  ): Promise<void> {
    const day = startedOn ?? this.today();
    await this.assertChange([], [{ startedOn: day, endedOn: null }]);
    await manager.save(
      manager.create(EmploymentPeriod, {
        companyId: worker.companyId,
        workerId: worker.id,
        startedOn: day,
        endedOn: null,
      }),
    );
  }

  /**
   * Ishdan bo'shatish: ochiq davr yopiladi va xodim BLOKLANADI (ketgan
   * odam tizimga kirmasin). O'zgaruvchi haq bunga bo'ysunmaydi — ketganidan
   * keyin yopilgan buyurtmaning puli baribir o'sha xodimga yoziladi.
   */
  async terminate(
    workerId: string,
    dto: TerminateEmploymentDto,
    actor: AuthUser,
    meta: ClientRequestMeta,
  ) {
    const worker = await this.requireWorker(workerId);
    if (worker.id === actor.userId) {
      throw new ForbiddenException("O'zingizni ishdan bo'shata olmaysiz");
    }
    if (dto.endedOn > this.today()) {
      throw new BadRequestException(
        "Oxirgi ish kuni kelajakda bo'lishi mumkin emas — o'sha kuni bo'shating",
      );
    }
    await this.dataSource.transaction(async (manager) => {
      const periods = await this.periodsOf(worker, manager);
      const open = openSpan(periods);
      if (!open) throw new BadRequestException('Xodim allaqachon ishdan ketgan');
      const before = periods.map((p) => this.toSpan(p));
      const after = periods.map((p) =>
        p === open ? { ...this.toSpan(p), endedOn: dto.endedOn } : this.toSpan(p),
      );
      await this.assertChange(before, after);

      open.endedOn = dto.endedOn;
      open.endReason = dto.reason?.trim() || null;
      open.endedById = actor.userId;
      await manager.save(open);
      if (worker.isActive) {
        await manager.update(User, { id: worker.id }, { isActive: false });
      }
    });

    // Ishdan ketgan xodimning qurilmalari yopiladi — qayta ishga olinganda
    // eski sessiya tirilib qolmasin.
    if (worker.isActive) {
      await this.sessions.revokeAll(worker.id, SessionRevokeReason.DEACTIVATED, {
        actorId: actor.userId,
      });
    }

    await this.audit(worker, actor, meta, {
      employmentEnd: { from: null, to: dto.endedOn },
      ...(worker.isActive ? { isActive: { from: true, to: false } } : {}),
    });
    return this.list(workerId);
  }

  /**
   * Qayta ishga olish — YANGI davr. Oradagi kunlar to'lanmaydi, eski
   * oylar tegilmaydi. Xodim yana tizimga kira oladi.
   */
  async rehire(
    workerId: string,
    dto: RehireDto,
    actor: AuthUser,
    meta: ClientRequestMeta,
  ) {
    const worker = await this.requireWorker(workerId);
    await this.dataSource.transaction(async (manager) => {
      const periods = await this.periodsOf(worker, manager);
      if (openSpan(periods)) {
        throw new BadRequestException('Xodim hozir ham ishlayapti');
      }
      const before = periods.map((p) => this.toSpan(p));
      await this.assertChange(before, [
        ...before,
        { startedOn: dto.startedOn, endedOn: null },
      ]);
      await manager.save(
        manager.create(EmploymentPeriod, {
          companyId: worker.companyId,
          workerId: worker.id,
          startedOn: dto.startedOn,
          endedOn: null,
        }),
      );
      if (!worker.isActive) {
        await manager.update(User, { id: worker.id }, { isActive: true });
      }
    });

    await this.audit(worker, actor, meta, {
      employmentStart: { from: null, to: dto.startedOn },
      ...(!worker.isActive ? { isActive: { from: false, to: true } } : {}),
    });
    return this.list(workerId);
  }

  /**
   * Sanani TUZATISH — kiritishdagi xato («1-sentabrdan ishlaydi, tizimga
   * 23-da kiritdik»). `endedOn: null` — oxirgi davrni qayta ochish, ya'ni
   * xato bo'shatishni bekor qilish; xodim ham qayta faollashadi.
   */
  async updatePeriod(
    workerId: string,
    periodId: string,
    dto: UpdateEmploymentPeriodDto,
    actor: AuthUser,
    meta: ClientRequestMeta,
  ) {
    const worker = await this.requireWorker(workerId);
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    let reopened = false;

    await this.dataSource.transaction(async (manager) => {
      const periods = await this.periodsOf(worker, manager);
      const target = periods.find((p) => p.id === periodId);
      if (!target) throw new NotFoundException('Ish davri topilmadi');
      const was = this.toSpan(target);
      const next: EmploymentSpan = {
        startedOn: dto.startedOn ?? was.startedOn,
        endedOn: dto.endedOn === undefined ? was.endedOn : dto.endedOn,
      };
      if (was.endedOn === null && next.endedOn !== null) {
        // Bo'shatish — o'z amali (bloklaydi, sababni so'raydi).
        throw new BadRequestException("Ishdan bo'shatish uchun alohida amaldan foydalaning");
      }
      if (next.endedOn !== null && next.endedOn > this.today()) {
        throw new BadRequestException("Oxirgi ish kuni kelajakda bo'lishi mumkin emas");
      }
      const before = periods.map((p) => this.toSpan(p));
      const after = periods.map((p) => (p === target ? next : this.toSpan(p)));
      await this.assertChange(before, after);

      if (next.startedOn !== was.startedOn) {
        changes.employmentStart = { from: was.startedOn, to: next.startedOn };
      }
      if (next.endedOn !== was.endedOn) {
        changes.employmentEnd = { from: was.endedOn, to: next.endedOn };
      }
      target.startedOn = next.startedOn;
      target.endedOn = next.endedOn;
      if (dto.endReason !== undefined) target.endReason = dto.endReason?.trim() || null;
      if (next.endedOn === null) {
        target.endReason = null;
        target.endedById = null;
        reopened = was.endedOn !== null;
      }
      await manager.save(target);
      if (reopened && !worker.isActive) {
        await manager.update(User, { id: worker.id }, { isActive: true });
        changes.isActive = { from: false, to: true };
      }
    });

    if (Object.keys(changes).length) await this.audit(worker, actor, meta, changes);
    return this.list(workerId);
  }

  private async audit(
    worker: User,
    actor: AuthUser,
    meta: ClientRequestMeta,
    changes: Record<string, { from: unknown; to: unknown }>,
  ) {
    await this.securityAudit.record({
      event: SecurityAuditEvent.USER_UPDATED,
      success: true,
      companyId: worker.companyId,
      actorId: actor.userId,
      actorRole: actor.role,
      targetUserId: worker.id,
      phoneAttempt: worker.phone,
      meta,
      metadata: { changes },
    });
  }
}
