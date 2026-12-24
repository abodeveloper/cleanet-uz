import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { formatSom } from '../../../common/utils/money.util';
import { User } from '../../../entities/user.entity';
import { ExpensesService } from '../../expenses/expenses.service';
import { EXPENSE_CATEGORY_LABEL_UZ } from '../../notifications/notification-actor';
import { PaymentsService } from '../../payments/payments.service';
import { WaiverRequestsService } from '../../payments/waiver-requests.service';
import type {
  AssistantActionProposal,
  AssistantActionResult,
  DecideRequestParams,
  ProposeOutcome,
} from './assistant-actions';
import {
  matchPending,
  type ApprovalRequest,
  type PendingRequest,
} from './approval-rules';

type Row = PendingRequest & { note: string | null; fromCash: boolean };

const none = (reason: string): ProposeOutcome => ({
  proposals: [],
  rejected: [reason],
});

/**
 * Chiqim va kechish so'roviga qaror (rahbar roziligi 2026-12-25). Ro'yxat ham,
 * bajarish ham ekrandagi servislardan; o'chirgich, bir martalik karta va rol —
 * `AssistantMoneyActionsService.confirm` da, boshqa pul amallari bilan bitta.
 */
@Injectable()
export class AssistantApprovalActionsService {
  constructor(
    private readonly expenses: ExpensesService,
    private readonly waivers: WaiverRequestsService,
    private readonly payments: PaymentsService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** Shu odam hal qila oladigan so'rovlargina — huquq shu ro'yxatda. */
  private async pending(
    kind: ApprovalRequest['kind'],
    user: AuthUser,
  ): Promise<Row[]> {
    if (kind === 'expense') return this.expenses.listDecidable(user);
    if (
      user.role !== UserRole.COMPANY_ADMIN &&
      user.role !== UserRole.CASHIER
    ) {
      return [];
    }
    return (await this.waivers.findPendingRequests()).map((r) => ({
      id: r.id,
      amount: Number(r.amount),
      byId: r.requestedById,
      byName: r.requestedByName,
      orderNumber: r.orderNumber,
      note: r.reason,
      fromCash: false,
    }));
  }

  async propose(
    message: string,
    req: ApprovalRequest,
    user: AuthUser,
    sign: (
      type: 'decide_request',
      params: DecideRequestParams,
    ) => Promise<AssistantActionProposal>,
  ): Promise<ProposeOutcome> {
    const word = req.kind === 'expense' ? 'chiqim' : 'kechish so‘rovi';
    const rows = await this.pending(req.kind, user);
    if (!rows.length) {
      return none(
        `Sizdan qaror kutayotgan ${word} yo‘q${req.kind === 'expense' ? '. Korxona pulidan chiqimni o‘sha pulni ushlab turgan odam tasdiqlaydi' : ''}`,
      );
    }
    const line = (r: Row) =>
      [
        r.orderNumber ? `№\u00a0${r.orderNumber}` : null,
        r.byName,
        r.category ? (EXPENSE_CATEGORY_LABEL_UZ[r.category] ?? null) : null,
        formatSom(r.amount),
      ]
        .filter(Boolean)
        .join(', ');
    const list = (items: Row[]) =>
      `${items.slice(0, 5).map(line).join('; ')}${items.length > 5 ? ` va yana ${items.length - 5} ta` : ''}`;
    if (req.all && rows.length > 1) {
      return none(
        `Hammasini birdan tasdiqlab bo‘lmaydi, har birini alohida ayting: ${list(rows)}`,
      );
    }
    const staff = await this.users.find({
      where: { companyId: user.companyId! },
      select: ['id', 'fullName'],
    });
    const found = matchPending(
      message,
      req,
      rows,
      staff.map((s) => ({ id: s.id, name: s.fullName })),
    );
    if (!found.length) {
      return none(
        `Bunday ${word} topilmadi. Sizdan kutayotganlari: ${list(rows)}`,
      );
    }
    if (found.length > 1) {
      return none(
        `Bir nechtasi mos keldi, summasini ham yozing: ${list(found)}`,
      );
    }
    if (!req.accept && !req.reason) {
      return none(
        'Rad etish sababi aytilmagan. Ikki nuqtadan keyin yozing (masalan «… rad et: chek yo‘q»)',
      );
    }
    const r = found[0];
    return {
      proposals: [
        await sign('decide_request', {
          jti: randomUUID(),
          kind: req.kind,
          id: r.id,
          accept: req.accept,
          amount: r.amount,
          who: r.byName,
          category: r.category ?? null,
          orderNumber: r.orderNumber ?? null,
          note: r.note,
          reason: req.accept ? null : req.reason,
          fromCash: r.fromCash,
        }),
      ],
      rejected: [],
    };
  }

  /** Kartadagi so'rov hali kutyaptimi, summasi o'shami, qaror hali shu odamdami. */
  async run(
    p: DecideRequestParams,
    user: AuthUser,
  ): Promise<{ result: AssistantActionResult; refId: string | null }> {
    const now = (await this.pending(p.kind, user)).find((r) => r.id === p.id);
    if (!now || Math.abs(now.amount - p.amount) > 0.01) {
      throw new BadRequestException(
        'So‘rov o‘zgargan yoki boshqa odam hal qilgan. Qayta so‘rang',
      );
    }
    if (p.kind === 'expense') {
      if (p.accept) await this.expenses.approve(p.id, user);
      else await this.expenses.reject(p.id, { reason: p.reason! }, user);
    } else {
      const request = p.accept
        ? await this.waivers.approveRequest(p.id, user)
        : (
            await this.waivers.rejectRequest(
              p.id,
              { rejectReason: p.reason! },
              user,
            )
          ).request;
      // Ekrandagi endpoint ham qarzni shu yerda yangilaydi.
      if (request.customerId) {
        await this.payments.refreshCustomerDebt(request.customerId);
      }
    }
    return {
      result: {
        ok: true,
        type: 'decide_request',
        kind: p.kind,
        accept: p.accept,
        amount: p.amount,
      },
      refId: p.id,
    };
  }
}
