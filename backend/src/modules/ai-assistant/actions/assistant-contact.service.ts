import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { Order } from '../../../entities/order.entity';
import { User } from '../../../entities/user.entity';
import { ROLE_LABELS } from '../tools/role-labels';
import { customerNavLink } from '../tools/assistant-nav-links';
import type { AssistantNavLink } from '../tools/assistant-tool.types';
import { foldText } from './action-text.util';
import { phoneText } from './assistant-actions';
import {
  AssistantCustomerFinderService,
  type FoundCustomer,
} from './assistant-customer-finder.service';
import { nameTokens, type NameToken } from './order-action-rules';
import { parsePhoneAsk } from './phone-ask';

/** Mijozlar ro'yxatini (`GET customers`) ko'radigan rollar — xuddi shu. */
const SEES_PHONES: readonly UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
];
const MAX = 5;

/** Telefon so'ralganda — bazadan, modelsiz (`phone-ask.ts`). */
@Injectable()
export class AssistantContactService {
  constructor(
    private readonly finder: AssistantCustomerFinderService,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** `refs` — oldingi javobda tilga olinganlar: «telefonini ber» kimnikiligi. */
  async answer(
    message: string,
    refs: string[],
    user: AuthUser,
  ): Promise<{ text: string; links: AssistantNavLink[] } | null> {
    if (!user.companyId || !SEES_PHONES.includes(user.role)) return null;
    const ask = parsePhoneAsk(message);
    if (!ask) return null;
    const companyId = user.companyId;
    let customers: FoundCustomer[] = [];
    if (ask.orderRef) customers = await this.ofOrder(ask.orderRef, companyId);
    else if (ask.tokens.length) {
      customers = await this.finder.byName(ask.tokens, companyId);
    }
    const staff = ask.orderRef ? [] : await this.staff(ask.tokens, companyId);
    if (!customers.length && !staff.length && !ask.tokens.length) {
      customers = await this.fromRefs(refs, companyId);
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
