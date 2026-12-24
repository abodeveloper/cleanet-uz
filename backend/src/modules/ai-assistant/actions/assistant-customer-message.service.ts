import { randomUUID } from 'node:crypto';
import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrderLifecycleStatus } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { Order } from '../../../entities/order.entity';
import {
  FIELD_WRITERS,
  STAFF_TO_CUSTOMER_MAX,
  StaffToCustomerService,
} from '../../telegram-bot/staff-to-customer.service';
import { AssistantActionUseService } from './assistant-action-use.service';
import type {
  AssistantActionProposal,
  AssistantActionResult,
  MessageCustomerParams,
  ProposeOutcome,
} from './assistant-actions';
import {
  AssistantCustomerFinderService,
  customerLabel,
} from './assistant-customer-finder.service';
import { extractUzPhone, foldText } from './action-text.util';
import type { CustomerMessageRequest } from './customer-message-rules';
import { nameTokens } from './order-action-rules';

type Target = {
  customerId: string;
  name: string;
  orderId?: string;
  orderNumber?: number;
};
const none = (reason: string): ProposeOutcome => ({
  proposals: [],
  rejected: [reason],
});

/** Haydovchi shu mijozga yo'l olgan (`driverTaskStep` → `en_route` bilan bir qoida). */
const headingNow = (o: Order): boolean =>
  (o.status === OrderLifecycleStatus.IN_TRANSIT && !o.pickupInVanAt) ||
  o.status === OrderLifecycleStatus.OUT_FOR_DELIVERY;

/** Mijoz o'qiydi — bosh harf bilan. */
const sentence = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** «Mijozga ayt …» — kimga ekanini BAZADAN topadi, taxmin qilmaydi. */
@Injectable()
export class AssistantCustomerMessageService {
  constructor(
    @Inject(forwardRef(() => StaffToCustomerService))
    private readonly out: StaffToCustomerService,
    private readonly finder: AssistantCustomerFinderService,
    private readonly uses: AssistantActionUseService,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
  ) {}

  /** `null` — mijoz topilmadi va «mijozga» deyilmagan: boshqa narsa so'ralgan. */
  async propose(
    r: CustomerMessageRequest,
    user: AuthUser,
    sign: (p: MessageCustomerParams) => Promise<AssistantActionProposal>,
  ): Promise<ProposeOutcome | null> {
    const companyId = user.companyId!;
    if (r.text.length > STAFF_TO_CUSTOMER_MAX) {
      return none(`Xabar juda uzun (${STAFF_TO_CUSTOMER_MAX} belgigacha)`);
    }
    const target = FIELD_WRITERS.includes(user.role)
      ? await this.own(r, user)
      : await this.any(r, companyId);
    if (target === null) return null;
    if (typeof target === 'string') return none(target);
    const blocked = await this.out.blockReason(companyId, target.customerId);
    if (blocked) return none(blocked);
    return {
      proposals: [
        await sign({ jti: randomUUID(), ...target, text: sentence(r.text) }),
      ],
      rejected: [],
    };
  }

  /** Dala xodimi — faqat o'ziga tayinlangan ochiq buyurtmalar orasidan. */
  private async own(
    r: CustomerMessageRequest,
    user: AuthUser,
  ): Promise<Target | string | null> {
    const all = (await this.out.ownOrders(user)).filter((o) => o.customer);
    const tokens = nameTokens(r.who);
    let hits = r.orderRef
      ? all.filter((o) => String(o.orderNumber) === r.orderRef)
      : tokens.length
        ? all.filter((o) => {
            const words = foldText(o.customer!.fullName).split(/[\s-]+/);
            return tokens.every((t) =>
              t.variants.some((v) => words.includes(v)),
            );
          })
        : all;
    if (r.orderRef && !hits.length) {
      return `№ ${r.orderRef} sizga tayinlanmagan`;
    }
    if (!hits.length) {
      if (!r.explicit) return null;
      return tokens.length
        ? `Sizga tayinlangan buyurtmalar orasida «${r.who}» ismli mijoz yo‘q`
        : 'Sizga tayinlangan ochiq buyurtma yo‘q';
    }
    // «Mijozga ayt, 10 daqiqada boraman» — hozir YO'LDA bo'lgani.
    if (!r.orderRef) {
      const going = hits.filter(headingNow);
      if (going.length) hits = going;
    }
    if (new Set(hits.map((o) => o.customerId)).size > 1) {
      const list = hits
        .slice(0, 5)
        .map((o) => `№ ${o.orderNumber} ${o.customer!.fullName}`)
        .join(', ');
      return `Qaysi mijozga? Raqami bilan yozing, masalan «№ ${hits[0].orderNumber} mijoziga ayt …». Sizda: ${list}`;
    }
    return this.ofOrder(hits[hits.length - 1], hits.length === 1);
  }

  private async any(
    r: CustomerMessageRequest,
    companyId: string,
  ): Promise<Target | string | null> {
    if (r.orderRef) {
      const o = await this.orders.findOne({
        where: { companyId, orderNumber: Number(r.orderRef) },
        relations: ['customer'],
      });
      return o?.customer
        ? this.ofOrder(o, true)
        : `№ ${r.orderRef} buyurtma topilmadi`;
    }
    const phone = extractUzPhone(r.who);
    const tokens = nameTokens(r.who);
    if (!phone && !tokens.length) {
      return r.explicit
        ? 'Qaysi mijozga? Ismi yoki buyurtma raqami bilan yozing, masalan «№ 12 mijoziga yoz: …»'
        : null;
    }
    const found = phone
      ? await this.finder.byPhone(phone, companyId)
      : await this.finder.byName(tokens, companyId);
    if (!found.length) {
      return r.explicit ? `«${r.who}» ismli mijoz topilmadi` : null;
    }
    if (found.length > 1) {
      return `Bir nechta mijoz topildi: ${found.slice(0, 5).map(customerLabel).join(', ')}. Telefon raqami yoki buyurtma raqami bilan yozing`;
    }
    return { customerId: found[0].id, name: found[0].fullName };
  }

  private ofOrder(o: Order, withOrder: boolean): Target {
    return {
      customerId: o.customerId!,
      name: o.customer!.fullName,
      ...(withOrder ? { orderId: o.id, orderNumber: o.orderNumber } : {}),
    };
  }

  /** Bir martalik: ikki bosish — mijozga ikki xabar. */
  confirm(
    p: MessageCustomerParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    return this.uses.once(p.jti, 'message_customer', user, async () => {
      const name = await this.out.send(p, user);
      return {
        result: { ok: true as const, type: 'message_customer' as const, name },
        refId: p.customerId,
      };
    });
  }
}
