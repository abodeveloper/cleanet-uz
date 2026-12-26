import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  activeDeclineReasons,
  DECLINE_REASON_UZ,
} from '../../../common/settings/lead-decline-reasons';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { CustomerOrderRequest } from '../../../entities/customer-order-request.entity';
import { OrderRequestsService } from '../../order-requests/order-requests.service';
import { extractUzPhone } from './action-text.util';
import { peopleIn, wordsOf } from './people-in-text';
import { UserRole } from '../../../common/enums';
import { parseLeadAssign } from './staff-day-rules';
import { AssistantActionUseService } from './assistant-action-use.service';
import { resolveCallAt } from './action-when';
import type {
  AssignLeadParams,
  AssistantActionProposal,
  AssistantActionResult,
  LeadOutcomeParams,
  ProposeOutcome,
} from './assistant-actions';
import {
  matchLeads,
  pickDeclineReason,
  type LeadOutcomeRequest,
} from './lead-outcome-rules';

const none = (reason: string): ProposeOutcome => ({
  proposals: [],
  rejected: [reason],
});

const leadLabel = (l: { name: string | null; phone: string | null }) =>
  [l.name, l.phone ? `…${l.phone.replace(/\D/g, '').slice(-4)}` : null]
    .filter(Boolean)
    .join(' ');

/** Qo'ng'iroq natijasi — «Murojaatlar» dagi tugmalarning o'zi (`outcome`). */
@Injectable()
export class AssistantLeadActionsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly requests: OrderRequestsService,
    private readonly uses: AssistantActionUseService,
  ) {}

  private async open(companyId: string) {
    const rows = await this.db.getRepository(CustomerOrderRequest).find({
      where: { companyId, status: 'pending' },
      relations: { customer: true },
      order: { createdAt: 'DESC' },
      take: 1000,
    });
    return rows.map((r) => ({
      id: r.id,
      name:
        r.customer?.fullName ?? r.customerName ?? r.instagramUsername ?? null,
      phone: r.customerPhone ?? r.customer?.phoneNumber ?? null,
      attempts: r.attempts ?? 0,
      hasBot: Boolean(r.chatId),
      ownerId: r.ownerId ?? null,
    }));
  }

  async propose(
    message: string,
    req: LeadOutcomeRequest,
    user: AuthUser,
    sign: (
      type: 'lead_outcome',
      params: LeadOutcomeParams,
    ) => Promise<AssistantActionProposal>,
  ): Promise<ProposeOutcome | null> {
    const found = matchLeads(message, await this.open(user.companyId!));
    // «Umid javob bermayapti» — hamkasb haqida: murojaat natijasi emas.
    if (!found.length && !extractUzPhone(message)) {
      const staff = await this.db.query<{ id: string; name: string }[]>(
        `SELECT id, full_name AS name FROM users WHERE company_id = $1 AND is_active`,
        [user.companyId],
      );
      if (peopleIn(wordsOf(message), staff).length) return null;
    }
    if (!found.length) {
      return none(
        'Ochiq murojaatlar orasida bunday odam topilmadi. Ismini to‘liq yoki telefon raqamini yozing',
      );
    }
    if (found.length > 1) {
      return none(
        `Bir nechta ochiq murojaat mos keldi: ${found.slice(0, 5).map(leadLabel).join(', ')}. Telefonining oxirgi 4 raqamini ham yozing`,
      );
    }
    const lead = found[0];
    const base = {
      jti: randomUUID(),
      requestId: lead.id,
      name: leadLabel(lead),
    };
    if (req.result === 'callback') {
      const at = req.when ? resolveCallAt(req.when) : null;
      if (!at) {
        return none(
          'Qachon qayta qo‘ng‘iroq qilish aytilmagan (masalan «ertaga soat 11 da qayta qo‘ng‘iroq qil dedi»)',
        );
      }
      return {
        proposals: [
          await sign('lead_outcome', {
            ...base,
            result: 'callback',
            callbackAt: at.toISOString(),
          }),
        ],
        rejected: [],
      };
    }
    if (req.result === 'declined') {
      const active = activeDeclineReasons(
        await this.requests.declineReasons(user.companyId!),
      );
      const reason = pickDeclineReason(message, req.reason, active);
      if (!reason) {
        const names = active.map((a) => a.name).join(', ');
        return none(
          req.reason
            ? `«${DECLINE_REASON_UZ[req.reason]}» sababi sozlamalarda o‘chirilgan. Hozirgi sabablar: ${names}`
            : `Nega voz kechgani aytilmagan. Sabablar: ${names}`,
        );
      }
      return {
        proposals: [
          await sign('lead_outcome', {
            ...base,
            result: 'declined',
            declineReason: reason.code,
            declineReasonName: reason.name,
            tells: lead.hasBot,
          }),
        ],
        rejected: [],
      };
    }
    return {
      proposals: [
        await sign('lead_outcome', {
          ...base,
          result: 'no_answer',
          attempt: lead.attempts + 1,
          closes:
            lead.attempts + 1 >=
            (await this.requests.callAttempts(user.companyId!)),
          tells: lead.hasBot,
        }),
      ],
      rejected: [],
    };
  }

  /** «Kamola murojaatini Jasurga ber» — ekrandagi «Boshqa xodimga berish». */
  async proposeAssign(
    message: string,
    user: AuthUser,
    sign: (
      type: 'assign_lead',
      params: AssignLeadParams,
    ) => Promise<AssistantActionProposal>,
  ): Promise<ProposeOutcome> {
    const staff = (await this.requests.assignees()).map((u) => ({
      id: u.id,
      name: u.fullName,
    }));
    const req = parseLeadAssign(message, staff);
    const to =
      req?.to === 'me' ? staff.filter((s) => s.id === user.userId) : req?.to;
    if (!req || !to?.length) {
      return none(
        `Murojaatni kimga berish aniq emas. Olishi mumkin bo‘lganlar: ${staff
          .slice(0, 8)
          .map((s) => s.name)
          .join(', ')}`,
      );
    }
    if (to.length > 1) {
      return none(
        `Bir nechta xodim mos keldi: ${to.map((s) => s.name).join(', ')}. Familiyasini ham yozing`,
      );
    }
    const found = matchLeads(req.rest, await this.open(user.companyId!));
    if (!found.length) {
      return none(
        'Ochiq murojaatlar orasida bunday odam topilmadi. Mijoz ismini to‘liq yoki telefon raqamini yozing',
      );
    }
    if (found.length > 1) {
      return none(
        `Bir nechta ochiq murojaat mos keldi: ${found.slice(0, 5).map(leadLabel).join(', ')}. Telefonining oxirgi 4 raqamini ham yozing`,
      );
    }
    const lead = found[0];
    if (lead.ownerId === to[0].id) {
      return none(`Bu murojaat allaqachon ${to[0].name} da`);
    }
    if (
      user.role === UserRole.OPERATOR &&
      lead.ownerId &&
      lead.ownerId !== user.userId
    ) {
      return none('Bu murojaat boshqa xodimda, uni rahbar yoki menejer beradi');
    }
    return {
      proposals: [
        await sign('assign_lead', {
          requestId: lead.id,
          name: leadLabel(lead),
          staffId: to[0].id,
          staffName: to[0].name,
          fromName: staff.find((s) => s.id === lead.ownerId)?.name ?? null,
        }),
      ],
      rejected: [],
    };
  }

  async confirmAssign(
    p: AssignLeadParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    await this.requests.assignLead(
      p.requestId,
      p.staffId,
      user,
      user.role !== UserRole.OPERATOR,
    );
    return {
      ok: true,
      type: 'assign_lead',
      name: p.name,
      staffName: p.staffName,
    };
  }

  /** Bir martalik karta: ikki marta bosish urinishlarni ikki marta sanardi. */
  confirm(
    p: LeadOutcomeParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    return this.uses.once(p.jti, 'lead_outcome', user, async () => {
      if (p.result === 'no_answer') {
        // Kartada «2-urinish» deyilgan; orada hamkasb yozgan bo'lsa bu
        // bosish murojaatni kutilmaganda yopib yuborishi mumkin.
        const now = await this.db.getRepository(CustomerOrderRequest).findOne({
          where: {
            id: p.requestId,
            companyId: user.companyId!,
            status: 'pending',
          },
          select: ['id', 'attempts'],
        });
        if (!now || (now.attempts ?? 0) + 1 !== p.attempt) {
          throw new BadRequestException(
            'Murojaat holati o‘zgardi. Qayta so‘rang',
          );
        }
      }
      await this.requests.outcome(
        p.requestId,
        {
          result: p.result,
          ...(p.callbackAt ? { callbackAt: p.callbackAt } : {}),
          ...(p.declineReason ? { declineReason: p.declineReason } : {}),
        },
        user,
      );
      return {
        result: {
          ok: true as const,
          type: 'lead_outcome' as const,
          result: p.result,
          name: p.name,
          ...(p.callbackAt ? { callbackAt: p.callbackAt } : {}),
        },
        refId: p.requestId,
      };
    });
  }
}
