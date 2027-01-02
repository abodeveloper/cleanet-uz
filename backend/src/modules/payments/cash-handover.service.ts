import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { NotificationCategory, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { formatSom } from '../../common/utils/money.util';
import {
  CashHandoverShort,
  type HandoverShortAnswer,
  type HandoverShortHolder,
} from '../../entities/cash-handover-short.entity';
import { Payment } from '../../entities/payment.entity';
import { actorLabelUz } from '../notifications/notification-actor';
import type { NotificationMessageKey } from '../notifications/notification-messages';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';

/** To'lov yonida ekranga chiqadigan kamlik holati. */
export interface HandoverShortView {
  id: string;
  expectedAmount: string;
  acceptedAmount: string;
  shortAmount: string;
  cashierName: string | null;
  cashierNote: string | null;
  createdAt: Date;
  handedOverAt: Date | null;
  answer: HandoverShortAnswer | null;
  answerNote: string | null;
  decision: HandoverShortHolder | null;
  decisionNote: string | null;
}

/** Xodim qo'lidagi, kassir hali qabul qilmagan naqd. */
const OWN_PENDING_CASH = `p.company_id = $1 AND p.collected_by_id = $2
  AND p.status = 'pending' AND p.payment_method = 'cash' AND p.external_provider IS NULL`;

/** Kimdaligi hal bo'lmagan pul «Topshirdim» ga qo'shilmaydi: u allaqachon bir marta berilgan deyilyapti. */
const NOT_CONTESTED = `NOT EXISTS (
  SELECT 1 FROM cash_handover_shorts s
   WHERE s.remainder_payment_id = p.id AND s.closed_at IS NULL
     AND s.answer IS DISTINCT FROM 'agreed' AND s.decision IS DISTINCT FROM 'worker')`;

/**
 * Naqdni kassirga topshirish DALILLARI (cash-model.md, 30–31-qatorlar):
 * «Topshirdim», kam qabulga xodim javobi va rahbar qarori. Hech biri pulni
 * ko'chirmaydi — pul faqat kassir qabul qilganda (`PaymentsService`) o'tadi.
 */
@Injectable()
export class CashHandoverService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /** `expectedTotal` — odam ekranda ko'rgan summa: boshqacha bo'lsa, u boshqa pulni tasdiqlagan bo'lardi. */
  async handOver(user: AuthUser, expectedTotal: number) {
    const companyId = this.tenantService.requireCompanyId();
    const total = await this.dataSource.transaction(async (manager) => {
      // Xom UPDATE: ustun `update: false` (qabul qilayotgan `save()` o'chirib yubormasin).
      const [rows] = await manager.query<[{ amount: string }[], number]>(
        `UPDATE payments p SET handed_over_at = now()
          WHERE ${OWN_PENDING_CASH} AND p.handed_over_at IS NULL AND ${NOT_CONTESTED}
          RETURNING p.amount`,
        [companyId, user.userId],
      );
      if (!rows.length) {
        throw new BadRequestException(
          'Topshiriladigan naqd pul yo‘q — sahifani yangilang',
        );
      }
      const sum = rows.reduce((s, r) => s + Number(r.amount), 0);
      if (Math.abs(sum - expectedTotal) > 0.01) {
        throw new BadRequestException(
          'Summa o‘zgargan — sahifani yangilab, qayta bosing',
        );
      }
      return sum.toFixed(2);
    });
    await this.notify(
      companyId,
      user.userId,
      (await this.recipients.cashReceivers(companyId)).filter(
        (id) => id !== user.userId,
      ),
      'cash_handed_over',
      'cash_handed_over',
      { amount: total },
      '/cash-handover',
    );
    return { total };
  }

  async undoHandOver(user: AuthUser) {
    const [, count] = await this.dataSource.query<[unknown[], number]>(
      `UPDATE payments p SET handed_over_at = NULL
        WHERE ${OWN_PENDING_CASH} AND p.handed_over_at IS NOT NULL`,
      [this.tenantService.requireCompanyId(), user.userId],
    );
    if (!count) {
      throw new BadRequestException(
        'Kassir bu pulni qabul qilib bo‘lgan — sahifani yangilang',
      );
    }
    return { ok: true };
  }

  /** Kutilayotgan to'lovlarga ochiq kamlik holatini biriktiradi. */
  async withShorts<T extends Payment>(
    payments: T[],
  ): Promise<(T & { short: HandoverShortView | null })[]> {
    const rows = payments.length
      ? await this.dataSource.getRepository(CashHandoverShort).find({
          where: {
            companyId: this.tenantService.requireCompanyId(),
            remainderPaymentId: In(payments.map((p) => p.id)),
            closedAt: IsNull(),
          },
          relations: { cashier: true },
        })
      : [];
    const byPayment = new Map(rows.map((r) => [r.remainderPaymentId, r]));
    return payments.map((p) => {
      const r = byPayment.get(p.id);
      return Object.assign(p, { short: r ? shortView(r) : null });
    });
  }

  /** Qisman qabul tranzaksiyasi ichida; xabar — tranzaksiyadan keyin (`notifyShort`). */
  async recordShort(
    manager: EntityManager,
    input: {
      payment: Payment;
      remainderId: string;
      expected: number;
      cashierNote: string | null;
      cashier: AuthUser;
    },
  ): Promise<CashHandoverShort | null> {
    const { payment } = input;
    if (!payment.collectedById) return null;
    return manager.save(
      manager.create(CashHandoverShort, {
        companyId: payment.companyId,
        workerId: payment.collectedById,
        cashierId: input.cashier.userId,
        paymentId: payment.id,
        remainderPaymentId: input.remainderId,
        expectedAmount: input.expected.toFixed(2),
        acceptedAmount: payment.amount,
        shortAmount: (input.expected - Number(payment.amount)).toFixed(2),
        cashierNote: input.cashierNote,
        handedOverAt: payment.handedOverAt,
      }),
    );
  }

  /** Qoldiq qabul qilindi (to'liq yoki qisman) — shu qoldiqdagi bahs tugadi. */
  async closeShort(manager: EntityManager, paymentId: string): Promise<void> {
    await manager.update(
      CashHandoverShort,
      { remainderPaymentId: paymentId, closedAt: IsNull() },
      { closedAt: new Date() },
    );
  }

  /** Topshirilgan yoki bahsli pulni yig'gan odam tahrir/bekor qilib yo'q qila olmaydi. */
  async assertEditable(
    manager: EntityManager,
    payment: Payment,
  ): Promise<void> {
    if (payment.handedOverAt) {
      throw new BadRequestException(
        'Bu pulni «Topshirdim» deb belgilagansiz. Avval «Kassaga topshirish» sahifasida belgini bekor qiling',
      );
    }
    const contested = await manager.exists(CashHandoverShort, {
      where: { remainderPaymentId: payment.id, closedAt: IsNull() },
    });
    if (contested) {
      throw new BadRequestException(
        'Kassir bu pulning bir qismini qabul qilgan — qolganini o‘zgartirib bo‘lmaydi',
      );
    }
  }

  notifyShort(short: CashHandoverShort, orderNumber: number | null) {
    return this.notify(
      short.companyId,
      short.cashierId,
      [short.workerId],
      'cash_handover_short',
      'cash_handover_short',
      {
        accepted: short.acceptedAmount,
        amount: short.shortAmount,
        ...(short.cashierNote ? { note: short.cashierNote } : {}),
      },
      '/my-cash',
      orderNumber,
    );
  }

  async answer(
    id: string,
    input: { answer: HandoverShortAnswer; note?: string },
    user: AuthUser,
  ) {
    const { short, orderNumber } = await this.change(id, (row) => {
      if (row.workerId !== user.userId) {
        throw new ForbiddenException('Bu pul sizga tegishli emas');
      }
      if (row.answer) {
        throw new BadRequestException('Siz allaqachon javob bergansiz');
      }
      row.answer = input.answer;
      row.answerNote = input.note?.trim() || null;
      row.answeredAt = new Date();
    });
    if (short.answer === 'disputed') {
      const params = {
        amount: short.shortAmount,
        expected: short.expectedAmount,
        accepted: short.acceptedAmount,
        ...(short.answerNote ? { note: short.answerNote } : {}),
      };
      const owners = (
        await this.recipients.byRole(short.companyId, UserRole.COMPANY_ADMIN)
      ).filter((o) => o !== user.userId);
      const send = (to: string[], msg: NotificationMessageKey) =>
        this.notify(
          short.companyId,
          user.userId,
          to,
          'cash_handover_disputed',
          msg,
          params,
          '/cash-handover',
          orderNumber,
        );
      await send(owners, 'cash_handover_disputed');
      if (short.cashierId) {
        await send([short.cashierId], 'cash_handover_disputed_cashier');
      }
    }
    return { ok: true };
  }

  /** Rahbar qarori pulni KO'CHIRMAYDI (0-qoida): kassirda bo'lsa, qoldiqni kassirning o'zi qabul qiladi. */
  async decide(
    id: string,
    input: { holder: HandoverShortHolder; note?: string },
    user: AuthUser,
  ) {
    const { short, orderNumber } = await this.change(id, (row) => {
      if (row.answer !== 'disputed') {
        throw new BadRequestException('Xodim bu summaga e’tiroz bildirmagan');
      }
      if (row.decision) {
        throw new BadRequestException(
          'Bu masala allaqachon hal qilingan — sahifani yangilang',
        );
      }
      row.decision = input.holder;
      row.decisionNote = input.note?.trim() || null;
      row.decidedById = user.userId;
      row.decidedAt = new Date();
    });
    const receivers = await this.recipients.cashReceivers(short.companyId);
    // Pulni olgan kassir ishdan ketgan bo'lsa — qolgan kassirlar biladi.
    const cashiers =
      short.cashierId && receivers.includes(short.cashierId)
        ? [short.cashierId]
        : receivers;
    const params = {
      amount: short.shortAmount,
      ...(short.decisionNote ? { note: short.decisionNote } : {}),
    };
    const inCashier = input.holder === 'cashier';
    const send = (to: string[], msg: NotificationMessageKey, url: string) =>
      this.notify(
        short.companyId,
        user.userId,
        to.filter((r) => r !== user.userId),
        'cash_handover_decided',
        msg,
        params,
        url,
        orderNumber,
      );
    await send(
      cashiers,
      inCashier
        ? 'cash_handover_decided_accept'
        : 'cash_handover_decided_with_worker',
      '/cash-handover',
    );
    await send(
      [short.workerId],
      inCashier
        ? 'cash_handover_decided_with_cashier'
        : 'cash_handover_decided_return',
      '/my-cash',
    );
    return { ok: true };
  }

  private change(id: string, apply: (row: CashHandoverShort) => void) {
    return this.dataSource.transaction(async (manager) => {
      const row = await manager.findOne(CashHandoverShort, {
        where: { id, companyId: this.tenantService.requireCompanyId() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row) throw new NotFoundException('Yozuv topilmadi');
      if (row.closedAt) {
        throw new BadRequestException(
          'Kassir bu pulni qabul qilib bo‘lgan — sahifani yangilang',
        );
      }
      apply(row);
      const short = await manager.save(row);
      const payment = await manager.findOne(Payment, {
        where: { id: row.remainderPaymentId },
        relations: { order: true },
      });
      return { short, orderNumber: payment?.order?.orderNumber ?? null };
    });
  }

  private async notify(
    companyId: string,
    actorId: string | null,
    recipientIds: string[],
    type: string,
    msg: NotificationMessageKey,
    params: Record<string, string>,
    url: string,
    orderNumber: number | null = null,
  ): Promise<void> {
    if (!recipientIds.length) return;
    const actor = actorId
      ? await this.recipients.actorById(companyId, actorId)
      : { name: null, role: null };
    const who = actorLabelUz(actor.role, actor.name);
    const n = orderNumber == null ? '' : ` — № ${orderNumber}`;
    const sum = formatSom(params.amount);
    const expected = params.expected ? formatSom(params.expected) : '';
    const accepted = params.accepted ? formatSom(params.accepted) : '';
    // Telegram va push shu matnni yuboradi; ilova `msg` bo'yicha o'z tilida chizadi.
    const text: Record<string, [string, string]> = {
      cash_handed_over: [
        `${who} naqd pul topshirdi: ${sum}`,
        'Pulni sanab, «To‘lov qabul qilish» sahifasida qabul qiling',
      ],
      cash_handover_short: [
        `Topshirgan pulingiz ${sum} kam qabul qilindi${n}`,
        '«Kassaga topshirish» sahifasida javob bering',
      ],
      cash_handover_disputed: [
        `${who} ${sum} kam qabul qilinganiga rozi emas${n}`,
        'Kassir va xodim bilan gaplashib, pul kimdaligini belgilang',
      ],
      cash_handover_disputed_cashier: [
        `${who} siz yozgan ${sum} kamlikka rozi emas${n}`,
        'Kassani qayta sanang. Pul kimdaligini rahbar belgilaydi',
      ],
      cash_handover_decided_accept: [
        `${who} ${sum} kassada deb belgiladi${n}`,
        'Shu summani «To‘lov qabul qilish» sahifasida qabul qiling',
      ],
      cash_handover_decided_with_worker: [
        `${who} ${sum} xodimda deb belgiladi${n}`,
        'Xodim pulni olib kelganda qabul qiling',
      ],
      cash_handover_decided_with_cashier: [
        `${who} ${sum} kassada deb belgiladi${n}`,
        'Bu pul sizdan so‘ralmaydi, uni kassir qabul qiladi',
      ],
      cash_handover_decided_return: [
        `${who} ${sum} sizda deb belgiladi${n}`,
        'Shu summani kassirga topshiring',
      ],
    };
    const [title, next] = text[msg];
    const body = [
      type === 'cash_handover_short'
        ? `Qabul qilgan: ${who} · Qabul qilindi: ${accepted}`
        : null,
      expected ? `Kutilgan: ${expected} · Qabul qilingan: ${accepted}` : null,
      params.note ? `Izoh: ${params.note}` : null,
      next,
    ]
      .filter(Boolean)
      .join(' · ');
    await this.notifications.deliver(
      companyId,
      recipientIds.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.PAYMENT,
        type,
        title,
        body,
        data: {
          msg,
          url,
          actorRole: actor.role,
          actorName: actor.name,
          ...params,
          ...(orderNumber == null ? {} : { orderNumber }),
        },
      })),
      [],
      actorId,
    );
  }
}

function shortView(r: CashHandoverShort): HandoverShortView {
  return {
    id: r.id,
    expectedAmount: r.expectedAmount,
    acceptedAmount: r.acceptedAmount,
    shortAmount: r.shortAmount,
    cashierName: r.cashier?.fullName ?? null,
    cashierNote: r.cashierNote,
    createdAt: r.createdAt,
    handedOverAt: r.handedOverAt,
    answer: r.answer,
    answerNote: r.answerNote,
    decision: r.decision,
    decisionNote: r.decisionNote,
  };
}
