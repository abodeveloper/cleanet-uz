import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import {
  CustomerOrderRequest,
  ORDER_REQUEST_MAX_ATTEMPTS,
} from '../../../entities/customer-order-request.entity';
import { OrderRequestsService } from '../../order-requests/order-requests.service';
import { AssistantActionUseService } from './assistant-action-use.service';
import { resolveCallAt } from './action-when';
import type {
  AssistantActionProposal,
  AssistantActionResult,
  LeadOutcomeParams,
  ProposeOutcome,
} from './assistant-actions';
import { matchLeads, type LeadOutcomeRequest } from './lead-outcome-rules';

const none = (reason: string): ProposeOutcome => ({
  proposals: [],
  rejected: [reason],
});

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
  ): Promise<ProposeOutcome> {
    const found = matchLeads(message, await this.open(user.companyId!));
    if (!found.length) {
      return none(
        'Ochiq murojaatlar orasida bunday odam topilmadi. Ismini to‘liq yoki telefon raqamini yozing',
      );
    }
    const label = (l: (typeof found)[number]) =>
      [l.name, l.phone ? `…${l.phone.replace(/\D/g, '').slice(-4)}` : null]
        .filter(Boolean)
        .join(' ');
    if (found.length > 1) {
      return none(
        `Bir nechta ochiq murojaat mos keldi: ${found.slice(0, 5).map(label).join(', ')}. Telefonining oxirgi 4 raqamini ham yozing`,
      );
    }
    const lead = found[0];
    const base = {
      jti: randomUUID(),
      requestId: lead.id,
      name: label(lead),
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
      if (!req.reason) {
        return none(
          'Nega voz kechgani aytilmagan: narx qimmat, vaqt to‘g‘ri kelmadi, kerak emas, boshqa joyga berdi, hududdan tashqarida yoki «boshqa sabab»',
        );
      }
      return {
        proposals: [
          await sign('lead_outcome', {
            ...base,
            result: 'declined',
            declineReason: req.reason,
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
          closes: lead.attempts + 1 >= ORDER_REQUEST_MAX_ATTEMPTS,
          tells: lead.hasBot,
        }),
      ],
      rejected: [],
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
