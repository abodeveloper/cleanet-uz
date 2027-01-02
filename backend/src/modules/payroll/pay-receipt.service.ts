import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { NotificationCategory, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { formatSom } from '../../common/utils/money.util';
import {
  EmployeePayReceipt,
  type PayReceiptAnswer,
  type PayReceiptDecision,
} from '../../entities/employee-pay-receipt.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { actorLabelUz } from '../notifications/notification-actor';
import type { NotificationMessageKey } from '../notifications/notification-messages';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * To'lov qatoridagi belgi: `waiting` — javob yo'q; `to_give` — rahbar
 * «berilmagan» degan, pul hali berilishi kerak; `given` — rahbar «berilgan» degan.
 */
export type PayReceiptState =
  'waiting' | 'received' | 'not_received' | 'to_give' | 'given';

export function payReceiptState(
  r: Pick<EmployeePayReceipt, 'answer' | 'decision'>,
): PayReceiptState {
  if (r.answer !== 'not_received') return r.answer ?? 'waiting';
  if (!r.decision) return 'not_received';
  return r.decision === 'given' ? 'given' : 'to_give';
}

/**
 * Xodimga berilgan pulni xodimning o'zi tasdiqlaydi (payout-payday.md, «The
 * employee confirms the money»). Faqat dalil: daftar, qoldiq va kun yopishga
 * tegmaydi.
 */
@Injectable()
export class PayReceiptService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /** To'lov tranzaksiyasi ichida; xabar — undan keyin (`notifyGiven`). */
  async open(
    manager: EntityManager,
    payments: EmployeePayment[],
    giver: AuthUser,
    extra: { isBonus?: boolean; note?: string | null } = {},
  ): Promise<EmployeePayReceipt | null> {
    const [first] = payments;
    // O'ziga yozgan odamdan «oldingizmi?» deb so'ralmaydi.
    if (!first || first.workerId === giver.userId) return null;
    return manager.save(
      manager.create(EmployeePayReceipt, {
        companyId: first.companyId,
        workerId: first.workerId,
        giverId: giver.userId,
        paymentIds: payments.map((p) => p.id),
        amount: payments.reduce((s, p) => s + Number(p.amount), 0).toFixed(2),
        paidAt: first.paidAt,
        isBonus: extra.isBonus ?? false,
        note: extra.note?.trim() || null,
      }),
    );
  }

  /** «Olmadim» hal bo'lguncha summani faqat rahbar o'zgartiradi. */
  async assertAmountEditable(
    manager: EntityManager,
    paymentId: string,
    user: AuthUser,
  ): Promise<void> {
    if (user.role === UserRole.COMPANY_ADMIN) return;
    const receipt = await this.openFor(manager, paymentId);
    const state = receipt && payReceiptState(receipt);
    if (state === 'not_received' || state === 'to_give') {
      throw new BadRequestException(
        'Xodim bu pulni olmaganini aytgan. Hal bo‘lguncha summani faqat rahbar o‘zgartiradi',
      );
    }
  }

  /**
   * Summa o'zgardi yoki to'lov o'chirildi: eski javob boshqa summa haqida edi,
   * savol qaytadan beriladi. Aks holda kassir «Oldim» dan keyin summani oshirardi.
   */
  async resync(
    manager: EntityManager,
    paymentId: string,
    user: AuthUser,
  ): Promise<EmployeePayReceipt | null> {
    const old = await this.openFor(manager, paymentId);
    const left = await manager.find(EmployeePayment, {
      where: { id: In(old?.paymentIds ?? [paymentId]) },
      order: { createdAt: 'ASC' },
    });
    const sum = left.reduce((s, p) => s + Number(p.amount), 0);
    if (old) {
      if (Math.abs(sum - Number(old.amount)) < 0.01) return null;
      await manager.update(
        EmployeePayReceipt,
        { id: old.id },
        { closedAt: new Date() },
      );
    }
    return this.open(manager, left, user, {
      isBonus: old?.isBonus,
      note: left[0]?.note,
    });
  }

  /** To'lov qatorlari uchun holat; eski (so'ralmagan) to'lovlar yo'q. */
  async states(paymentIds: string[]): Promise<Map<string, PayReceiptState>> {
    const out = new Map<string, PayReceiptState>();
    if (!paymentIds.length) return out;
    const rows = await this.dataSource
      .getRepository(EmployeePayReceipt)
      .createQueryBuilder('r')
      .where('r.company_id = :companyId', {
        companyId: this.tenantService.requireCompanyId(),
      })
      .andWhere('r.closed_at IS NULL')
      .andWhere('r.payment_ids && ARRAY[:...paymentIds]::uuid[]', {
        paymentIds,
      })
      .getMany();
    for (const r of rows) {
      for (const id of r.paymentIds) out.set(id, payReceiptState(r));
    }
    return out;
  }

  /** Xodimning javobini kutayotgan yoki hali hal bo'lmagan pullari. */
  async mine(user: AuthUser) {
    return (await this.unresolved())
      .filter((r) => r.workerId === user.userId)
      .map(receiptView);
  }

  /** Rahbar va kassir: xodim «olmadim» degan pullar. */
  async disputed() {
    return (await this.unresolved())
      .filter((r) => r.answer === 'not_received')
      .map(receiptView);
  }

  async answer(
    id: string,
    input: { answer: PayReceiptAnswer; note?: string },
    user: AuthUser,
  ) {
    const receipt = await this.change(id, (row) => {
      if (row.workerId !== user.userId) {
        throw new ForbiddenException('Bu pul sizga tegishli emas');
      }
      const state = payReceiptState(row);
      if (state === 'received' || state === 'given') {
        throw new BadRequestException('Bu savol yopilgan — sahifani yangilang');
      }
      if (input.answer === 'not_received' && state !== 'waiting') {
        throw new BadRequestException('Siz allaqachon javob bergansiz');
      }
      row.answer = input.answer;
      row.answeredAt = new Date();
      // «Oldim» da avvalgi «olmadim» izohi qoladi: nima bo'lgani ko'rinsin.
      if (input.answer === 'not_received') {
        row.answerNote = input.note?.trim() || null;
      }
    });
    if (input.answer === 'not_received') {
      const owners = (
        await this.recipients.byRole(receipt.companyId, UserRole.COMPANY_ADMIN)
      ).filter((o) => o !== user.userId);
      await this.notify(
        receipt,
        user.userId,
        owners,
        'pay_not_received',
        'pay_not_received',
        receipt.answerNote,
      );
      if (receipt.giverId && !owners.includes(receipt.giverId)) {
        await this.notify(
          receipt,
          user.userId,
          [receipt.giverId],
          'pay_not_received',
          'pay_not_received_giver',
          receipt.answerNote,
        );
      }
    }
    return { ok: true };
  }

  /** Rahbar qarori pulni ko'chirmaydi: «berilmagan» bo'lsa, bergan odam o'sha pulni beradi. */
  async decide(
    id: string,
    input: { decision: PayReceiptDecision; note?: string },
    user: AuthUser,
  ) {
    const receipt = await this.change(id, (row) => {
      if (payReceiptState(row) !== 'not_received') {
        throw new BadRequestException(
          'Bu masala allaqachon hal qilingan — sahifani yangilang',
        );
      }
      row.decision = input.decision;
      row.decisionNote = input.note?.trim() || null;
      row.decidedById = user.userId;
      row.decidedAt = new Date();
    });
    const given = input.decision === 'given';
    const send = (to: string | null, msg: NotificationMessageKey) =>
      this.notify(
        receipt,
        user.userId,
        to && to !== user.userId ? [to] : [],
        'pay_receipt_decided',
        msg,
        receipt.decisionNote,
      );
    await send(
      receipt.workerId,
      given ? 'pay_decided_given' : 'pay_decided_not_given',
    );
    await send(
      receipt.giverId,
      given ? 'pay_decided_given_giver' : 'pay_decided_not_given_giver',
    );
    return { ok: true };
  }

  async notifyGiven(receipt: EmployeePayReceipt | null, changed = false) {
    if (!receipt) return;
    await this.notify(
      receipt,
      receipt.giverId,
      [receipt.workerId],
      'pay_given',
      changed
        ? 'pay_given_changed'
        : receipt.isBonus
          ? 'pay_given_bonus'
          : 'pay_given',
      receipt.note,
    );
  }

  private openFor(manager: EntityManager, paymentId: string) {
    return manager
      .createQueryBuilder(EmployeePayReceipt, 'r')
      .where('r.closed_at IS NULL')
      .andWhere(':paymentId = ANY(r.payment_ids)', { paymentId })
      .getOne();
  }

  private unresolved() {
    return this.dataSource
      .getRepository(EmployeePayReceipt)
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.worker', 'worker')
      .leftJoinAndSelect('r.giver', 'giver')
      .where('r.company_id = :companyId', {
        companyId: this.tenantService.requireCompanyId(),
      })
      .andWhere('r.closed_at IS NULL')
      .andWhere(
        `(r.answer IS NULL OR (r.answer = 'not_received' AND r.decision IS DISTINCT FROM 'given'))`,
      )
      .orderBy('r.created_at', 'ASC')
      .getMany();
  }

  private change(id: string, apply: (row: EmployeePayReceipt) => void) {
    return this.dataSource.transaction(async (manager) => {
      const row = await manager.findOne(EmployeePayReceipt, {
        where: { id, companyId: this.tenantService.requireCompanyId() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row) throw new NotFoundException('Yozuv topilmadi');
      if (row.closedAt) {
        throw new BadRequestException(
          'Bu to‘lov o‘zgargan yoki o‘chirilgan — sahifani yangilang',
        );
      }
      apply(row);
      return manager.save(row);
    });
  }

  private async notify(
    receipt: EmployeePayReceipt,
    actorId: string | null,
    recipientIds: string[],
    type: string,
    msg: NotificationMessageKey,
    note: string | null,
  ): Promise<void> {
    if (!recipientIds.length) return;
    const actor = actorId
      ? await this.recipients.actorById(receipt.companyId, actorId)
      : { name: null, role: null };
    const who = actorLabelUz(actor.role, actor.name);
    const sum = formatSom(receipt.amount);
    const answer =
      '«Hisobim» sahifasida «Oldim» yoki «Olmadim» deb javob bering';
    // Telegram va push shu matnni yuboradi; ilova `msg` bo'yicha o'z tilida chizadi.
    const text: Record<string, [string, string]> = {
      pay_given: [`${who} sizga ${sum} berganini yozdi`, answer],
      pay_given_bonus: [`${who} sizga ${sum} mukofot berganini yozdi`, answer],
      pay_given_changed: [
        `${who} sizga berilgan pulni ${sum} qilib o‘zgartirdi`,
        answer,
      ],
      pay_not_received: [
        `${who} ${sum}ni olmaganini aytdi`,
        'Pulni yozgan odam va xodim bilan gaplashib, «Maosh berish» sahifasida qaror qiling',
      ],
      pay_not_received_giver: [
        `${who} siz yozgan ${sum}ni olmaganini aytdi`,
        'Bermagan bo‘lsangiz, pulni xodimga bering. U «Oldim» deb tasdiqlaydi',
      ],
      pay_decided_given: [
        `${who} ${sum} sizga berilgan deb belgiladi`,
        'Savolingiz bo‘lsa, rahbar bilan gaplashing',
      ],
      pay_decided_not_given: [
        `${who} ${sum} sizga berilmagan deb belgiladi`,
        'Pulni olgach, «Hisobim» sahifasida «Oldim»ni bosing',
      ],
      pay_decided_given_giver: [
        `${who} ${sum} xodimga berilgan deb belgiladi`,
        'Sizdan boshqa narsa talab qilinmaydi',
      ],
      pay_decided_not_given_giver: [
        `${who} ${sum} xodimga berilmagan deb belgiladi`,
        'Shu pulni xodimga bering. Yangi to‘lov yozmang, u allaqachon yozilgan',
      ],
    };
    const [title, next] = text[msg];
    // Sana faqat bugungi bo'lmasa: yopilgan kunga yozilgan pul ham shu yerda bilinadi.
    const day = businessDayKeyOf(receipt.paidAt);
    const paidOn = day === businessDayKeyOf(new Date()) ? null : day;
    const body = [
      paidOn ? `Sana: ${paidOn.split('-').reverse().join('.')}` : null,
      note ? `Izoh: ${note}` : null,
      next,
    ]
      .filter(Boolean)
      .join(' · ');
    await this.notifications.deliver(
      receipt.companyId,
      recipientIds.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.PAYMENT,
        type,
        title,
        body,
        data: {
          msg,
          url:
            recipientId === receipt.workerId
              ? '/my-account'
              : '/payroll/payday',
          actorRole: actor.role,
          actorName: actor.name,
          amount: receipt.amount,
          ...(paidOn ? { paidOn } : {}),
          ...(note ? { note } : {}),
        },
      })),
      [],
      actorId,
    );
  }
}

function receiptView(r: EmployeePayReceipt) {
  return {
    id: r.id,
    workerId: r.workerId,
    workerName: r.worker.fullName,
    role: r.worker.role,
    avatarUrl: r.worker.avatarUrl ?? null,
    giverName: r.giver?.fullName ?? null,
    amount: Number(r.amount),
    paidAt: r.paidAt,
    isBonus: r.isBonus,
    note: r.note,
    answerNote: r.answerNote,
    decisionNote: r.decisionNote,
    state: payReceiptState(r),
  };
}
