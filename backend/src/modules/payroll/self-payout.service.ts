import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  FinancialAuditAction,
  FinancialAuditEntityType,
  NotificationCategory,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { FinancialAuditService } from '../../common/services/financial-audit.service';
import { TenantService } from '../../common/services/tenant.service';
import { formatSom } from '../../common/utils/money.util';
import { SelfPayoutRequest } from '../../entities/self-payout-request.entity';
import { User } from '../../entities/user.entity';
import { actorLabelUz } from '../notifications/notification-actor';
import type { NotificationMessageKey } from '../notifications/notification-messages';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { NotificationsService } from '../notifications/notifications.service';

/** Rahbar tasdig'i bilan bajarilayotgan yozuv: tasdiq tranzaksiyasi va kim tasdiqlagani. */
export interface SelfPayoutApproval {
  manager: EntityManager;
  approverId: string;
}

/** Pul hali chiqmadi — mijoz «yozildi» demasin. */
export interface SelfPayoutPending {
  pendingApproval: true;
  requestId: string;
}

export type OpenSelfPayout = Pick<SelfPayoutRequest, 'kind' | 'amount'> &
  Partial<
    Pick<
      SelfPayoutRequest,
      'paymentType' | 'paidInCash' | 'sourcePlaceId' | 'cashCloseId' | 'note'
    >
  >;

const DECIDED = 'Bu so‘rov allaqachon hal qilingan — sahifani yangilang';

/**
 * Kassir O'ZIGA yozadigan pul (egasi, 2027-01-01): rahbar tasdiqlaguncha na
 * to'lov, na daftar yozuvi paydo bo'ladi. Tekshiruv roldan emas,
 * «oluvchi = yozayotgan odam» dan — boshqa xodimga pul berish avvalgidek darhol.
 */
@Injectable()
export class SelfPayoutService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly audit: FinancialAuditService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  async open(
    input: OpenSelfPayout,
    user: AuthUser,
  ): Promise<SelfPayoutPending> {
    const companyId = this.tenantService.requireCompanyId();
    const repo = this.dataSource.getRepository(SelfPayoutRequest);
    const saved = await repo
      .save(
        repo.create({
          ...input,
          companyId,
          workerId: user.userId,
          status: 'pending',
        }),
      )
      .catch((e: { code?: string }) => {
        if (e?.code !== '23505') throw e;
        throw new BadRequestException(
          'Avvalgi so‘rovingizni rahbar hali ko‘rmagan. Summasi o‘zgargan bo‘lsa, avval uni bekor qiling',
        );
      });
    await this.notify(
      saved,
      user,
      await this.recipients.byRole(companyId, UserRole.COMPANY_ADMIN),
      'self_payout_requested',
      saved.cashCloseId
        ? 'self_payout_requested_closed'
        : saved.kind === 'bonus'
          ? 'self_payout_requested_bonus'
          : 'self_payout_requested',
    );
    return { pendingApproval: true, requestId: saved.id };
  }

  /** Rahbar — hammasini, kassir — faqat o'zinikini ko'radi. */
  pending(user: AuthUser): Promise<SelfPayoutRequest[]> {
    return this.dataSource.getRepository(SelfPayoutRequest).find({
      where: {
        companyId: this.tenantService.requireCompanyId(),
        status: 'pending',
        ...(user.role === UserRole.COMPANY_ADMIN
          ? {}
          : { workerId: user.userId }),
      },
      relations: { worker: true },
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Tasdiq va pul yozuvi BITTA tranzaksiyada: yozuv rad etilsa (kun yopilgan,
   * kassa arxivlangan) so'rov ham kutayotganicha qoladi.
   */
  async approve(
    id: string,
    approver: AuthUser,
    execute: (
      request: SelfPayoutRequest,
      requester: AuthUser,
      approval: SelfPayoutApproval,
    ) => Promise<{ id: string }>,
  ): Promise<{ ok: true }> {
    const request = await this.dataSource.transaction(async (manager) => {
      const row = await this.lockPending(manager, id);
      // Kassir keyin rahbar bo'lib qolsa ham o'z so'rovini o'zi tasdiqlamaydi.
      if (row.workerId === approver.userId) {
        throw new ForbiddenException(
          'O‘z so‘rovingizni o‘zingiz tasdiqlay olmaysiz',
        );
      }
      const worker = await manager.findOne(User, {
        where: { id: row.workerId, companyId: row.companyId },
      });
      if (!worker?.isActive) {
        throw new BadRequestException(
          'Bu xodim endi ishlamaydi. So‘rovni rad eting, pulni boshqa kassir bersin',
        );
      }
      // Pul so'ragan kassirning kassasidan chiqadi: huquqi BUGUNGI rolidan.
      const requester: AuthUser = {
        sub: worker.id,
        userId: worker.id,
        companyId: row.companyId,
        role: worker.role,
        fullName: worker.fullName,
      };
      const result = await execute(row, requester, {
        manager,
        approverId: approver.userId,
      });
      row.status = 'approved';
      row.reviewedById = approver.userId;
      row.reviewedAt = new Date();
      row.resultId = result.id;
      await manager.save(row);
      await this.audit.record(
        {
          entityType:
            row.kind === 'bonus'
              ? FinancialAuditEntityType.PAYROLL_ADJUSTMENT
              : FinancialAuditEntityType.EMPLOYEE_PAYMENT,
          entityId: result.id,
          action: FinancialAuditAction.APPROVE,
          actor: approver,
          snapshot: {
            workerId: worker.id,
            workerName: worker.fullName,
            amount: row.amount,
            note: row.note,
          },
        },
        manager,
      );
      return row;
    });
    await this.notify(
      request,
      approver,
      [request.workerId],
      'self_payout_approved',
      // Yopilgan kunda pul allaqachon olingan: «olishingiz mumkin» deyilmaydi.
      request.cashCloseId
        ? 'self_payout_approved_closed'
        : request.kind === 'bonus' && !request.paidInCash
          ? 'self_payout_approved_bonus'
          : 'self_payout_approved',
    );
    return { ok: true };
  }

  async reject(id: string, reason: string, approver: AuthUser) {
    const request = await this.close(id, (row) => {
      if (row.workerId === approver.userId) {
        throw new ForbiddenException(
          'O‘z so‘rovingizni «Bekor qilish» bilan qaytaring',
        );
      }
      row.status = 'rejected';
      row.reviewedById = approver.userId;
      row.rejectReason = reason.trim();
    });
    await this.notify(
      request,
      approver,
      [request.workerId],
      'self_payout_rejected',
      request.cashCloseId
        ? 'self_payout_rejected_closed'
        : 'self_payout_rejected',
    );
    return { ok: true };
  }

  async cancel(id: string, user: AuthUser) {
    await this.close(id, (row) => {
      if (row.workerId !== user.userId) {
        throw new ForbiddenException(
          'Faqat o‘z so‘rovingizni bekor qila olasiz',
        );
      }
      row.status = 'cancelled';
    });
    return { ok: true };
  }

  private close(id: string, change: (row: SelfPayoutRequest) => void) {
    return this.dataSource.transaction(async (manager) => {
      const row = await this.lockPending(manager, id);
      change(row);
      row.reviewedAt = new Date();
      return manager.save(row);
    });
  }

  private async lockPending(manager: EntityManager, id: string) {
    const row = await manager.findOne(SelfPayoutRequest, {
      where: { id, companyId: this.tenantService.requireCompanyId() },
      lock: { mode: 'pessimistic_write' },
    });
    if (!row) throw new NotFoundException('So‘rov topilmadi');
    if (row.status !== 'pending') throw new BadRequestException(DECIDED);
    return row;
  }

  private async notify(
    request: SelfPayoutRequest,
    actor: AuthUser,
    recipientIds: string[],
    type: string,
    msg: NotificationMessageKey,
  ): Promise<void> {
    const { name: actorName, role: actorRole } =
      await this.recipients.actorById(request.companyId, actor.userId);
    const who = actorLabelUz(actorRole, actorName);
    const sum = formatSom(request.amount);
    // Telegram va push shu matnni yuboradi; ilova `msg` bo'yicha o'z tilida chizadi.
    const text: Record<string, [string, string]> = {
      self_payout_requested: [
        `${who} o‘ziga ${sum} olish uchun ruxsat so‘radi`,
        '«Maosh berish» sahifasida tasdiqlang yoki rad eting',
      ],
      self_payout_requested_bonus: [
        `${who} o‘ziga ${sum} mukofot yozish uchun ruxsat so‘radi`,
        '«Maosh berish» sahifasida tasdiqlang yoki rad eting',
      ],
      self_payout_approved: [
        `${who} so‘rovingizni tasdiqladi: ${sum}`,
        'Pulni olishingiz mumkin, yozuv hisobingizga kiritildi',
      ],
      self_payout_approved_bonus: [
        `${who} mukofotingizni tasdiqladi: ${sum}`,
        'Summa hisobingizga qo‘shildi',
      ],
      self_payout_rejected: [
        `${who} so‘rovingizni rad etdi: ${sum}`,
        'Kassadan pul olmang',
      ],
      self_payout_requested_closed: [
        `${who} yopilgan kunda o‘ziga olgan ${sum}ni yozishga ruxsat so‘radi`,
        '«Maosh berish» sahifasida tasdiqlang yoki rad eting',
      ],
      self_payout_approved_closed: [
        `${who} yopilgan kundagi yozuvingizni tasdiqladi: ${sum}`,
        'Summa hisobingizdan ayrildi, o‘sha kunning kamomadi izohlandi',
      ],
      self_payout_rejected_closed: [
        `${who} yopilgan kundagi yozuvingizni rad etdi: ${sum}`,
        'O‘sha kunning kamomadi izohlanmagan holda qoldi',
      ],
    };
    const [title, next] = text[msg];
    const body = [
      type === 'self_payout_requested' && request.note
        ? `Izoh: ${request.note}`
        : null,
      request.rejectReason ? `Sabab: ${request.rejectReason}` : null,
      next,
    ]
      .filter(Boolean)
      .join(' · ');
    const inApp: RoutedNotification[] = recipientIds.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.PAYMENT,
      type,
      title,
      body,
      data: {
        msg,
        url:
          type === 'self_payout_approved' ? '/my-account' : '/payroll/payday',
        amount: request.amount,
        actorRole,
        actorName,
        ...(type === 'self_payout_requested' && request.note
          ? { note: request.note }
          : {}),
        ...(request.rejectReason ? { reason: request.rejectReason } : {}),
      },
    }));
    await this.notifications.deliver(
      request.companyId,
      inApp,
      [],
      actor.userId,
    );
  }
}
