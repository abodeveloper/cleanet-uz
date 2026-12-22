import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import {
  CustomerSource,
  OperatorCallOutcome,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  OrderType,
} from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { Order } from '../../../entities/order.entity';
import { FollowUpsService } from '../../follow-ups/follow-ups.service';
import { OrdersService } from '../../orders/orders.service';
import { extractUzPhone } from './action-text.util';
import { AssistantActionUseService } from './assistant-action-use.service';
import type {
  AssistantActionProposal,
  AssistantActionResult,
  CancelOrderParams,
  CreateOrderDraftParams,
  ProposeOutcome,
} from './assistant-actions';
import {
  AssistantCustomerFinderService,
  customerLabel,
  phoneTail,
  type FoundCustomer,
} from './assistant-customer-finder.service';
import type { AskId, DirectCommand } from './direct-command';
import {
  cancelCategoryOf,
  nameAnswerOf,
  nameTokens,
  newCustomerNameOf,
  parseCancelRequest,
  parseCreateOrder,
} from './order-action-rules';

type OrderActionType = 'create_order_draft' | 'cancel_order';
type Signer = (
  type: OrderActionType,
  params: CreateOrderDraftParams | CancelOrderParams,
) => Promise<AssistantActionProposal>;

const MAX_OPTIONS = 5;
const refuse = (reason: string): ProposeOutcome => ({
  proposals: [],
  rejected: [reason],
});
const ask = (id: AskId, options?: string[]): ProposeOutcome => ({
  proposals: [],
  rejected: [],
  ask: { id, options },
});

/**
 * Buyurtma OCHISH va BEKOR QILISH — MODELSIZ (2026-12-22). Ochish ekrandagi
 * «Yangi buyurtma» yo'lidan (`handleOperatorCall`): buyumsiz, chunki gilam
 * o'lchami qabulda ma'lum emas. Ilgari `OrdersService.create` xizmat va dona
 * bilan chaqirilardi — m² xizmatda u DOIM «o'lcham shart» deb rad etardi va
 * ochiq murojaat yopilmay qolardi. Aytilgan xizmat va son izohga yoziladi.
 */
@Injectable()
export class AssistantOrderActionsService {
  constructor(
    @InjectRepository(Order) private readonly orderRepo: Repository<Order>,
    private readonly finder: AssistantCustomerFinderService,
    private readonly followUps: FollowUpsService,
    private readonly orders: OrdersService,
    private readonly uses: AssistantActionUseService,
  ) {}

  async proposeCreate(
    cmd: DirectCommand,
    user: AuthUser,
    sign: Signer,
  ): Promise<ProposeOutcome> {
    const companyId = user.companyId!;
    const req = parseCreateOrder(cmd.command);
    const said = [cmd.command, ...cmd.answers.map((a) => a.text)];
    const phone =
      said.map(extractUzPhone).filter(Boolean).pop() ??
      cmd.context?.phone ??
      null;
    const nameAnswer = cmd.answers
      .filter((a) => a.ask === 'create_name')
      .map((a) => nameAnswerOf(a.text))
      .pop();
    const whoAnswer = cmd.answers.filter((a) => a.ask !== 'create_name').pop();

    let customer: FoundCustomer | null = null;
    if (phone) {
      const found = await this.finder.byPhone(phone, companyId);
      if (found.length > 1) {
        return ask(
          'create_many',
          found.slice(0, MAX_OPTIONS).map(customerLabel),
        );
      }
      customer = found[0] ?? null;
      if (customer && !customer.isActive) {
        return refuse(
          `${customer.fullName} — nofaol mijoz, avval uni «Mijozlar» sahifasida faollashtiring`,
        );
      }
    } else {
      const tail = /^\D*(\d{4})\D*$/.exec(whoAnswer?.text ?? '')?.[1];
      // Javobda ism bo'lsa — o'sha; aks holda buyruqning o'zidan.
      const tokens =
        [...said]
          .reverse()
          .map(nameTokens)
          .find((t) => t.length) ??
        (cmd.context?.name ? nameTokens(cmd.context.name) : []);
      if (!tail && tokens.length === 0) return ask('create_customer');
      let found = await this.finder.byName(tokens, companyId);
      if (tail) {
        const byTail = found.filter((c) => phoneTail(c.phoneNumber) === tail);
        found = byTail.length
          ? byTail
          : await this.finder.byTail(tail, companyId);
      }
      if (found.length === 0) return ask('create_not_found');
      if (found.length > 1) {
        return ask(
          'create_many',
          found.slice(0, MAX_OPTIONS).map(customerLabel),
        );
      }
      customer = found[0];
    }

    // Yangi odam yoki ismi noma'lum karta — ismsiz buyurtma ochilmaydi.
    let customerName = customer?.fullName ?? '';
    const needsName = !customer || customer.nameUnknown;
    if (needsName) {
      const name =
        nameAnswer ?? said.map(newCustomerNameOf).filter(Boolean).pop() ?? null;
      if (!name) return ask('create_name');
      customerName = name;
    }

    const params: CreateOrderDraftParams = {
      jti: randomUUID(),
      customerId: customer?.id ?? null,
      customerName,
      phoneTail: phoneTail(customer?.phoneNumber ?? phone),
      newCustomer: !customer,
      ...(needsName && phone ? { phone } : {}),
      ...(customer?.nameUnknown ? { setName: true } : {}),
      mode: req.mode,
      pickup: req.pickup,
      express: req.express && req.mode === 'workshop',
      note: req.note,
      ...(customer?.isBlacklisted ? { blacklisted: true } : {}),
    };
    return {
      proposals: [await sign('create_order_draft', params)],
      rejected: [],
    };
  }

  async proposeCancel(
    cmd: DirectCommand,
    user: AuthUser,
    sign: Signer,
  ): Promise<ProposeOutcome> {
    const req = parseCancelRequest(cmd.command);
    const answer = (id: AskId) =>
      cmd.answers.filter((a) => a.ask === id).pop()?.text;
    const ref =
      /\d{1,8}/.exec(answer('cancel_order') ?? '')?.[0] ??
      req.orderRef ??
      (cmd.context?.orderRef || null);
    if (!ref) return ask('cancel_order');
    const order = await this.orderRepo.findOne({
      where: { companyId: user.companyId!, orderNumber: Number(ref) },
      select: ['id', 'orderNumber', 'status', 'paidAmount'],
    });
    if (!order) return refuse(`№ ${ref} buyurtma topilmadi`);
    if (order.status === OrderLifecycleStatus.CANCELLED) {
      return refuse(`№ ${ref} allaqachon bekor qilingan`);
    }
    if (order.status === OrderLifecycleStatus.COMPLETED) {
      return refuse(`№ ${ref} yakunlangan — uni bekor qilib bo‘lmaydi`);
    }
    // `cancelOrder` ham shuni tekshiradi, lekin sabab bosishdan OLDIN aytilsin.
    if (Number(order.paidAmount) > 0.001) {
      return refuse(
        `№ ${ref} bo‘yicha to‘lov qabul qilingan — avval buyurtma sahifasida pulni qaytaring, keyin bekor qiling`,
      );
    }
    const reason = (answer('cancel_reason') ?? req.reason).trim().slice(0, 300);
    if (!reason) return ask('cancel_reason');
    const params: CancelOrderParams = {
      jti: randomUUID(),
      orderId: order.id,
      orderNumber: order.orderNumber,
      category: cancelCategoryOf(reason),
      reason,
    };
    return { proposals: [await sign('cancel_order', params)], rejected: [] };
  }

  confirmCreate(
    params: CreateOrderDraftParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    return this.uses.once(params.jti, 'create_order_draft', user, async () => {
      const order = await this.openOrder(params, user);
      return {
        result: {
          ok: true,
          type: 'create_order_draft',
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerName: params.customerName,
        },
        refId: order.id,
      };
    });
  }

  private async openOrder(
    params: CreateOrderDraftParams,
    user: AuthUser,
  ): Promise<{ id: string; orderNumber: number }> {
    const companyId = user.companyId!;
    // Yangi mijoz: karta kutayotganda (yoki birinchi urinishda) shu raqam
    // bazaga tushgan bo'lishi mumkin — «mijoz mavjud» xatosi chiqmasin.
    let customerId = params.customerId;
    if (!customerId && params.phone) {
      const [found] = await this.finder.byPhone(params.phone, companyId);
      customerId = found?.id ?? null;
    }
    const onSite = params.mode === 'on_site';
    const before = customerId
      ? await this.latestOrder(customerId, companyId)
      : null;
    try {
      const r = (await this.followUps.handleOperatorCall(
        {
          ...(customerId
            ? {
                customerId,
                ...(params.setName
                  ? { customerName: params.customerName }
                  : {}),
              }
            : {
                newCustomer: {
                  fullName: params.customerName,
                  phoneNumber: params.phone!,
                  // Qayerdan bilgani so'ralmagan — taxmin yozilmaydi.
                  source: CustomerSource.UNKNOWN,
                },
              }),
          outcome: OperatorCallOutcome.ORDER,
          fulfillmentMode: onSite
            ? OrderFulfillmentMode.ON_SITE
            : OrderFulfillmentMode.WORKSHOP,
          ...(onSite
            ? {}
            : {
                pickupMode:
                  params.pickup === 'customer'
                    ? OrderLogisticsMode.CUSTOMER
                    : OrderLogisticsMode.DRIVER,
                orderType: params.express
                  ? OrderType.EXPRESS
                  : OrderType.STANDARD,
              }),
          ...(params.note ? { notes: params.note } : {}),
        },
        user,
      )) as { order?: { id: string; orderNumber: number } };
      if (!r.order) throw new Error('Buyurtma ochilmadi');
      return r.order;
    } catch (err) {
      // Buyurtma saqlangach murojaatni yopish yiqilsa ham xato keladi —
      // qayta bosish IKKINCHI buyurtma ochmasin.
      const id =
        customerId ??
        (await this.finder
          .byPhone(params.phone!, companyId)
          .then(([c]) => c?.id ?? null)
          .catch(() => null));
      const saved = id
        ? await this.latestOrder(id, companyId).catch(() => null)
        : null;
      if (saved && saved.id !== before?.id) return saved;
      throw err;
    }
  }

  private latestOrder(customerId: string, companyId: string) {
    return this.orderRepo.findOne({
      where: { companyId, customerId },
      select: ['id', 'orderNumber'],
      order: { orderNumber: 'DESC' },
    });
  }

  confirmCancel(
    params: CancelOrderParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    return this.uses.once(params.jti, 'cancel_order', user, async () => {
      // Holat, to'lov va huquq — `cancelOrder` ning O'ZIDA qayta tekshiriladi.
      await this.orders.cancelOrder(
        params.orderId,
        { category: params.category, reason: params.reason },
        user,
      );
      return {
        result: {
          ok: true,
          type: 'cancel_order',
          orderId: params.orderId,
          orderNumber: params.orderNumber,
        },
        refId: params.orderId,
      };
    });
  }
}
