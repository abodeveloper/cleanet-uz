import {
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { OrderLifecycleStatus, UserRole } from '../../../common/enums';
import { toCyrillic } from '../../../common/utils/uz-cyrillic.util';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import {
  orderWindow,
  timeWindowLabel,
} from '../../../common/utils/time-window.util';
import { Order } from '../../../entities/order.entity';
import { User } from '../../../entities/user.entity';
import { OrderQueryService } from '../../orders/order-query.service';
import { ROLE_LABELS } from '../tools/role-labels';
import {
  FIELD_WRITERS,
  StaffToCustomerService,
} from '../../telegram-bot/staff-to-customer.service';
import { customerNavLink, orderNavLink } from '../tools/assistant-nav-links';
import type { AssistantNavLink } from '../tools/assistant-tool.types';
import { foldText } from './action-text.util';
import { phoneText } from './assistant-actions';
import {
  AssistantCustomerFinderService,
  type FoundCustomer,
} from './assistant-customer-finder.service';
import { nameTokens, type NameToken } from './order-action-rules';
import {
  collectText,
  debtText,
  orderStatusText,
  parseNamedStatusAsk,
  parseOrderStatusAsk,
} from './order-status-ask';
import { isCollectAsk, parseDebtAsk } from './quick-asks';
import { parseAddressAsk, parsePhoneAsk, type PhoneAsk } from './phone-ask';

/** Mijozlar ro'yxatini (`GET customers`) ko'radigan rollar — xuddi shu. */
const SEES_PHONES: readonly UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
];
/** `customer_debt_search` bilan bir xil: menejer pulni ko'rmaydi. */
const SEES_DEBT: readonly UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.OPERATOR,
  UserRole.CASHIER,
];
const MAX = 5;
const CLOSED: readonly OrderLifecycleStatus[] = [
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.CANCELLED,
  OrderLifecycleStatus.LOST,
];

type ContactAnswer = { text: string; links: AssistantNavLink[] };

/** Oldingi javobda tilga olingan YAGONA buyurtma; ko'p bo'lsa taxmin yo'q. */
function onlyOrder(refs: string[]): string | null {
  const n = new Set(refs.flatMap((r) => /№\s*(\d+)/.exec(r)?.[1] ?? []));
  return n.size === 1 ? [...n][0] : null;
}

const joined = (a: string | null, b: string | null): string =>
  [a?.trim(), b?.trim()].filter(Boolean).join(', ');

/** Buyurtma manzili; yozilmagan bo'lsa — mijoz kartasidagisi. */
function orderAddress(orders: Order[]): ContactAnswer {
  return {
    text: orders
      .slice(0, MAX)
      .map((o) => {
        const at =
          joined(o.serviceAddress, o.serviceAddressDetails) ||
          joined(
            o.customer?.address ?? null,
            o.customer?.addressDetails ?? null,
          );
        return `**№ ${o.orderNumber}**, ${o.customer?.fullName ?? 'mijoz'} — ${at || 'manzil yozilmagan'}`;
      })
      .join('\n\n'),
    links: orders.slice(0, 3).map((o) => orderNavLink(o.id, o.orderNumber)),
  };
}

/** Telefon so'ralganda — bazadan, modelsiz (`phone-ask.ts`). */
@Injectable()
export class AssistantContactService {
  constructor(
    private readonly finder: AssistantCustomerFinderService,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @Inject(forwardRef(() => StaffToCustomerService))
    private readonly toCustomer: StaffToCustomerService,
    private readonly orderQuery: OrderQueryService,
  ) {}

  /** `refs` — oldingi javobda tilga olinganlar: «telefonini ber» kimnikiligi. */
  async answer(
    message: string,
    refs: string[],
    user: AuthUser,
    locale = 'uz-latn',
    /** Oldingi javob matni — «telefonini ber» kim haqida ekani. */
    lastAnswer = '',
    /** Undan oldingi javob: oxirgisida ism yo'q yoki model uni xato yozgan. */
    earlier = '',
  ): Promise<ContactAnswer | null> {
    if (!user.companyId) return null;
    if (
      locale.startsWith('uz') &&
      FIELD_WRITERS.includes(user.role) &&
      isCollectAsk(message)
    ) {
      const found = await this.collectAnswer(user);
      return locale === 'uz-cyrl'
        ? { ...found, text: toCyrillic(found.text) }
        : found;
    }
    const debtOf = locale.startsWith('uz') ? parseDebtAsk(message) : null;
    if (debtOf) {
      const found = await this.debtAnswer(debtOf, user);
      if (found) {
        return locale === 'uz-cyrl'
          ? { ...found, text: toCyrillic(found.text) }
          : found;
      }
    }
    const status = parseOrderStatusAsk(message);
    // Ruscha va inglizcha savolga model o'sha tilda javob beradi.
    const named = status ? null : parseNamedStatusAsk(message);
    if ((status || named) && locale.startsWith('uz')) {
      const found = status
        ? await this.statusAnswer(status, user)
        : await this.namedStatus(named!, user);
      return found && locale === 'uz-cyrl'
        ? { ...found, text: toCyrillic(found.text) }
        : found;
    }
    const ask = parseAddressAsk(message) ?? parsePhoneAsk(message);
    if (!ask) return null;
    // Haydovchi va joyida yuvuvchi — faqat o'ziga tayinlangan buyurtmalarniki.
    if (FIELD_WRITERS.includes(user.role)) return this.own(ask, refs, user);
    if (!SEES_PHONES.includes(user.role)) return null;
    if (ask.address)
      return this.addressAnswer(ask, refs, user.companyId, lastAnswer);
    const companyId = user.companyId;
    let customers: FoundCustomer[] = [];
    if (ask.orderRef) customers = await this.ofOrder(ask.orderRef, companyId);
    else if (ask.tokens.length) {
      customers = await this.finder.byName(ask.tokens, companyId);
    }
    const staff = ask.orderRef ? [] : await this.staff(ask.tokens, companyId);
    if (!customers.length && !staff.length && !ask.tokens.length) {
      customers = await this.talkedAbout(lastAnswer, refs, companyId);
      if (!customers.length) {
        customers = await this.finder.namedIn(earlier, companyId);
      }
    }
    if (!customers.length && !staff.length) return null;
    const lines = [
      ...customers
        .slice(0, MAX)
        .map((c) => `**${c.fullName}** — ${phoneText(c.phoneNumber ?? '')}`),
      ...staff
        .slice(0, MAX)
        .map(
          (u) =>
            `**${u.fullName}** (${ROLE_LABELS[u.role] ?? u.role}) — ${phoneText(u.phone)}`,
        ),
    ];
    return {
      text:
        lines.length === 1 ? lines[0] : lines.map((l) => `- ${l}`).join('\n'),
      links: customers
        .slice(0, 3)
        .map((c) => customerNavLink(c.id, c.fullName)),
    };
  }

  /** Qo'lidagi yetkazish va tashriflarda mijozdan olinadigan pul. */
  private async collectAnswer(user: AuthUser): Promise<ContactAnswer> {
    const mine = (await this.toCustomer.ownOrders(user)).filter(
      (o) =>
        o.deliveryDriverId === user.userId || o.onSiteWasherId === user.userId,
    );
    return {
      text: collectText(
        mine.map((o) => ({
          orderNumber: o.orderNumber,
          name: o.customer?.fullName ?? null,
          total: Number(o.totalAmount),
          due:
            Number(o.totalAmount) -
            Number(o.paidAmount) -
            Number(o.waivedAmount ?? 0),
        })),
      ),
      links: mine.slice(0, 3).map((o) => orderNavLink(o.id, o.orderNumber)),
    };
  }

  /**
   * «Kamolaning qarzi qancha». Qarz — faqat YOPILGAN buyurtmalarniki
   * (`debtBalance`); ochiq buyurtmadagi to'lanmagan pul alohida aytiladi.
   */
  private async debtAnswer(
    name: string,
    user: AuthUser,
  ): Promise<ContactAnswer | null> {
    if (!SEES_DEBT.includes(user.role)) return null;
    const companyId = user.companyId!;
    const tokens = nameTokens(name);
    const [found, staff] = await Promise.all([
      this.finder.byName(tokens, companyId),
      this.staff(tokens, companyId),
    ]);
    // Shu ismli xodim ham bor — kimning qarzi so'ralgani noma'lum.
    if (found.length !== 1 || staff.length) return null;
    const c = found[0];
    const open = (
      await this.orders.find({
        where: { companyId, customerId: c.id, status: Not(In([...CLOSED])) },
        order: { orderNumber: 'ASC' },
        take: 30,
      })
    )
      .map((o) => ({
        o,
        due:
          Number(o.totalAmount) -
          Number(o.paidAmount) -
          Number(o.waivedAmount ?? 0),
      }))
      .filter((x) => x.due > 0);
    return {
      text: debtText(
        c.fullName,
        Number(c.debtBalance ?? 0),
        open.map((x) => ({ orderNumber: x.o.orderNumber, due: x.due })),
      ),
      links: [
        customerNavLink(c.id, c.fullName),
        ...open.slice(0, 3).map((x) => orderNavLink(x.o.id, x.o.orderNumber)),
      ],
    };
  }

  /** Mijoz ismi bilan: ochiq buyurtmalari, bo'lmasa oxirgisi. Ikkilansa — modelga. */
  private async namedStatus(
    name: string,
    user: AuthUser,
  ): Promise<ContactAnswer | null> {
    if (!SEES_PHONES.includes(user.role)) return null;
    const companyId = user.companyId!;
    const tokens = nameTokens(name);
    const found = await this.finder.byName(tokens, companyId);
    if (found.length !== 1) return null;
    const all = await this.orders.find({
      where: { companyId, customerId: found[0].id },
      select: ['id', 'orderNumber', 'status'],
      order: { orderNumber: 'DESC' },
      take: 20,
    });
    const open = all.filter((o) => !CLOSED.includes(o.status));
    const shown = open.length ? open.slice(0, 3) : all.slice(0, 1);
    if (!shown.length) return null;
    const parts: ContactAnswer[] = [];
    for (const o of shown) {
      const one = await this.statusAnswer(String(o.orderNumber), user);
      // Bittasini ham aytib bo'lmasa (joyida yuvish) — to'liq javob modelda.
      if (!one) return null;
      parts.push(one);
    }
    const more = open.length - shown.length;
    return {
      text: [
        ...parts.map((p) => p.text),
        ...(more > 0 ? [`Yana ${more} ta ochiq buyurtmasi bor.`] : []),
      ].join('\n\n'),
      links: [
        ...new Map(
          parts.flatMap((p) => p.links).map((l) => [l.href, l]),
        ).values(),
      ].slice(0, 4),
    };
  }

  /** «№ 12 holati» — buyurtma sahifasini ochadigan har rol; pul faqat idoraga. */
  private async statusAnswer(
    ref: string,
    user: AuthUser,
  ): Promise<ContactAnswer | null> {
    const office = SEES_PHONES.includes(user.role);
    let o: Awaited<ReturnType<OrderQueryService['findAssistantSummary']>>;
    try {
      o = await this.orderQuery.findAssistantSummary(ref, user);
    } catch (err) {
      if (!(err instanceof NotFoundException)) throw err;
      return { text: `№ ${ref} buyurtma topilmadi.`, links: [] };
    }
    const when = (kind: 'pickup' | 'delivery') =>
      timeWindowLabel(orderWindow(o, kind), 'uz', null);
    const text = orderStatusText(
      {
        ...o,
        pickupWhen: when('pickup'),
        deliveryWhen: when('delivery'),
        pickupDriver: o.driverName,
        deliveryDriver: o.deliveryDriverName,
      },
      { money: office },
    );
    if (!text) return null;
    return {
      text,
      links: [
        orderNavLink(o.id, o.orderNumber),
        ...(office && o.customerId && o.customerName
          ? [customerNavLink(o.customerId, o.customerName)]
          : []),
      ],
    };
  }

  /** Diktovkada ism to'g'ri yozilishi uchun (mijoz ismlari yuborilmaydi). */
  async staffNames(user: AuthUser): Promise<string[]> {
    if (!user.companyId) return [];
    const rows = await this.users.find({
      where: { companyId: user.companyId, isActive: true },
      select: ['id', 'fullName'],
      order: { fullName: 'ASC' },
      take: 60,
    });
    return rows.map((u) => u.fullName);
  }

  /** Suhbatdagi yagona mijoz — «unga ertaga 11 da qo'ng'iroq rejala». */
  async subject(
    refs: string[],
    user: AuthUser,
    answer = '',
    /** «Unga ayt» — xodim ham bo'lishi mumkin. */
    orStaff = false,
  ): Promise<{ person: string | null; order: string | null }> {
    const order = onlyOrder(refs);
    if (!user.companyId || !SEES_PHONES.includes(user.role)) {
      return { person: null, order };
    }
    const [one, more] = await this.talkedAbout(answer, refs, user.companyId);
    // Javobda bir necha mijoz — «u» kimligi noma'lum.
    if (more) return { person: null, order };
    if (!one) {
      return {
        person: orStaff ? await this.onlyStaffIn(answer, user) : null,
        order,
      };
    }
    const same = await this.finder.byName(
      nameTokens(one.fullName),
      user.companyId,
    );
    return {
      person: same.length === 1 ? one.fullName : one.phoneNumber,
      order,
    };
  }

  /**
   * Suhbat kim haqida: avval javob MATNI, keyin havolalar. Havola boshqa
   * odamniki bo'lishi mumkin: matn Gulnora haqida edi, qarzdorlar ro'yxatidan
   * tushgan havola esa Kamolaning telefonini berdi (2026-12-25).
   */
  private async talkedAbout(
    answer: string,
    refs: string[],
    companyId: string,
  ): Promise<FoundCustomer[]> {
    const named = await this.finder.namedIn(answer, companyId);
    return named.length ? named : this.fromRefs(refs, companyId);
  }

  /** Javobda to'liq ismi bilan aytilgan bitta xodim («… — Umid Qodirov»). */
  private async onlyStaffIn(
    answer: string,
    user: AuthUser,
  ): Promise<string | null> {
    if (!answer) return null;
    const said = foldText(answer);
    const rows = await this.users.find({
      where: { companyId: user.companyId!, isActive: true },
      select: ['id', 'fullName'],
    });
    const named = rows.filter(
      (u) =>
        u.id !== user.userId &&
        /\s/.test(u.fullName.trim()) &&
        said.includes(foldText(u.fullName.trim())),
    );
    return named.length === 1 ? named[0].fullName : null;
  }

  private async addressAnswer(
    ask: PhoneAsk,
    refs: string[],
    companyId: string,
    lastAnswer: string,
  ): Promise<ContactAnswer | null> {
    const ref = ask.orderRef ?? (ask.tokens.length ? null : onlyOrder(refs));
    if (ref) {
      const order = await this.orders.findOne({
        where: { companyId, orderNumber: Number(ref) },
        relations: ['customer'],
      });
      return order ? orderAddress([order]) : null;
    }
    const people = ask.tokens.length
      ? await this.finder.byName(ask.tokens, companyId)
      : await this.talkedAbout(lastAnswer, refs, companyId);
    if (!people.length) return null;
    return {
      text: people
        .slice(0, MAX)
        .map(
          (c) =>
            `**${c.fullName}** — ${c.address?.trim() || 'manzil yozilmagan'}`,
        )
        .join('\n\n'),
      links: people.slice(0, 3).map((c) => customerNavLink(c.id, c.fullName)),
    };
  }

  private async own(
    ask: PhoneAsk,
    refs: string[],
    user: AuthUser,
  ): Promise<ContactAnswer | null> {
    const numbers = ask.orderRef
      ? [ask.orderRef]
      : ask.tokens.length
        ? []
        : [onlyOrder(refs)].filter((n) => n !== null);
    const mine = (await this.toCustomer.ownOrders(user)).filter((o) => {
      if (!o.customer) return false;
      if (numbers.length) return numbers.includes(String(o.orderNumber));
      if (!ask.tokens.length) return false;
      const words = foldText(o.customer.fullName).split(/[\s-]+/);
      return ask.tokens.every((t) => t.variants.some((v) => words.includes(v)));
    });
    if (!mine.length) {
      return ask.orderRef
        ? {
            text: `№ ${ask.orderRef} hozir sizga tayinlanmagan, shuning uchun mijoz ma’lumotini ko‘rsatib bo‘lmaydi. Kerak bo‘lsa, operatordan so‘rang.`,
            links: [],
          }
        : null;
    }
    if (ask.address) return orderAddress(mine);
    return {
      text: mine
        .slice(0, MAX)
        .map(
          (o) =>
            `**${o.customer!.fullName}** (№ ${o.orderNumber}) — ${phoneText(o.customer!.phoneNumber ?? '')}`,
        )
        .join('\n\n'),
      links: mine.slice(0, 3).map((o) => orderNavLink(o.id, o.orderNumber)),
    };
  }

  private async ofOrder(
    ref: string,
    companyId: string,
  ): Promise<FoundCustomer[]> {
    const order = await this.orders.findOne({
      where: { companyId, orderNumber: Number(ref) },
      relations: ['customer'],
    });
    return order?.customer?.phoneNumber ? [order.customer] : [];
  }

  private async staff(tokens: NameToken[], companyId: string): Promise<User[]> {
    if (!tokens.length) return [];
    const rows = await this.users.find({
      where: { companyId, isActive: true },
      select: ['id', 'fullName', 'phone', 'role'],
    });
    return rows.filter((u) => {
      const words = foldText(u.fullName).split(/[\s-]+/);
      return tokens.every((t) => t.variants.some((v) => words.includes(v)));
    });
  }

  /** Oxirgi javobdagi BITTA odam yoki bitta buyurtma — ko'p bo'lsa taxmin yo'q. */
  private async fromRefs(
    refs: string[],
    companyId: string,
  ): Promise<FoundCustomer[]> {
    const orders = refs.flatMap((r) => /№\s*(\d+)/.exec(r)?.[1] ?? []);
    const people: FoundCustomer[] = [];
    for (const label of refs.filter((r) => !/№|\d/.test(r)).slice(0, 5)) {
      const tokens = nameTokens(label);
      if (tokens.length < 2) continue;
      const found = await this.finder.byName(tokens, companyId);
      if (found.length === 1) people.push(found[0]);
    }
    const unique = [...new Map(people.map((p) => [p.id, p])).values()];
    if (unique.length === 1) return unique;
    return unique.length === 0 && new Set(orders).size === 1
      ? this.ofOrder(orders[0], companyId)
      : [];
  }
}
