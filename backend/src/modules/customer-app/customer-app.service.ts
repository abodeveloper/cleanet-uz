import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getJwtSecret } from '../../config/jwt.config';
import {
  OrderLifecycleStatus,
  isTerminalItemStatus,
} from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { TelegramChatPref } from '../../entities/telegram-chat-pref.entity';
import { companyHasCustomerBot } from '../companies/company-telegram.util';
import { CompanyClickService } from '../click/company-click.service';
import {
  type BotLocale,
  isBotLocale,
  localeFromTelegram,
  withBotLocale,
} from '../telegram-bot/telegram-locale';
import {
  customerFacingStatus,
  customerItemView,
  customerScheduleFact,
  formatBusinessDay,
  orderDiscountTotal,
} from '../telegram-bot/telegram-order-format';
import { customerStages } from './customer-app-view';
import { verifyTelegramInitData } from './telegram-init-data';

/** Mijoz tokeni — xodim tokenidan ALOHIDA sir va auditoriya bilan. */
const AUDIENCE = 'customer-app';
const TOKEN_TTL = '12h';
const ORDERS_LIMIT = 30;

/** Yopilgan buyurtma — qoldig'i «to'lanadi» emas, qarz (botdagi «Hisobim» bilan bir xil). */
const CLOSED: string[] = [
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.CANCELLED,
];

export type CustomerAppContext = {
  customerId: string;
  companyId: string;
};

type TokenPayload = { sub: string; cid: string };

/**
 * Telegram Mini App — mijozning buyurtmalari va hisobi.
 *
 * FAQAT O'QISH. Kim ekani `initData` imzosidan (korxona botining tokeni
 * bilan), keyin qisqa muddatli MIJOZ tokeni. Bu token xodim API'siga
 * kira olmaydi: sir ham, auditoriya ham boshqa, xodim strategiyasi uni
 * umuman tanimaydi.
 *
 * Matnlar (holat nomi, o'lcham, narx, sana) bot bilan BITTA manbadan —
 * `telegram-order-format.ts`. Aks holda bot va ilova bitta buyurtmani
 * ikki xil aytardi.
 */
@Injectable()
export class CustomerAppService {
  private readonly secret: string;

  constructor(
    config: ConfigService,
    private readonly jwt: JwtService,
    private readonly companyClick: CompanyClickService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(TelegramChatPref)
    private readonly prefRepo: Repository<TelegramChatPref>,
  ) {
    this.secret = `${getJwtSecret(config)}:${AUDIENCE}`;
  }

  /**
   * `initData` → mijoz tokeni. Raqami botga ulanmagan odamga token
   * berilmaydi (`linked: false`) — u botda «Raqamni ulashish» ni bosadi.
   */
  async session(companyId: string, initData: string) {
    const company = await this.companyRepo.findOne({
      where: { id: companyId, isActive: true },
    });
    if (!company || !companyHasCustomerBot(company)) {
      throw new NotFoundException('Korxona topilmadi');
    }
    const user = verifyTelegramInitData(
      initData,
      company.telegramBotToken!.trim(),
    );
    if (!user) throw new UnauthorizedException('Telegram tasdig‘i yaroqsiz');

    const pref = await this.prefRepo.findOne({ where: { chatId: user.id } });
    const locale: BotLocale = isBotLocale(pref?.locale)
      ? pref.locale
      : localeFromTelegram(user.languageCode);

    // Shaxsiy chatda chat id = foydalanuvchi id.
    const customer = await this.customerRepo.findOne({
      where: { companyId, telegramChatId: user.id },
      select: ['id'],
    });
    const base = { locale, companyName: company.name };
    if (!customer) return { ...base, linked: false as const };

    const token = await this.jwt.signAsync(
      { sub: customer.id, cid: companyId } satisfies TokenPayload,
      { secret: this.secret, audience: AUDIENCE, expiresIn: TOKEN_TTL },
    );
    return { ...base, linked: true as const, token };
  }

  async resolve(authorization?: string): Promise<CustomerAppContext> {
    const token = authorization?.replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new UnauthorizedException();
    try {
      const p = await this.jwt.verifyAsync<TokenPayload>(token, {
        secret: this.secret,
        audience: AUDIENCE,
      });
      return { customerId: p.sub, companyId: p.cid };
    } catch {
      throw new UnauthorizedException();
    }
  }

  /** Bosh ekran: hisob va buyurtmalar ro'yxati. */
  async overview(ctx: CustomerAppContext, locale: BotLocale) {
    const [company, customer, orders, canPayOnline] = await Promise.all([
      this.companyRepo.findOne({
        where: { id: ctx.companyId },
        select: ['id', 'name', 'logoUrl', 'phone', 'customerPhone'],
      }),
      this.customerRepo.findOne({
        where: { id: ctx.customerId, companyId: ctx.companyId },
        select: ['id', 'fullName', 'debtBalance', 'debtDueAt'],
      }),
      this.orderRepo.find({
        where: { companyId: ctx.companyId, customerId: ctx.customerId },
        relations: ['items'],
        order: { orderNumber: 'DESC' },
        take: ORDERS_LIMIT,
      }),
      this.companyClick.isCheckoutReady(ctx.companyId),
    ]);
    if (!customer || !company) throw new UnauthorizedException();

    return withBotLocale(locale, () => {
      const list = orders.map((o) => this.summary(o));
      const debt = Math.max(0, Number(customer.debtBalance) || 0);
      return {
        company: {
          name: company.name,
          logoUrl: company.logoUrl,
          phone: company.customerPhone?.trim() || company.phone?.trim() || null,
        },
        customer: { fullName: customer.fullName },
        account: {
          debt: debt > 0.5 ? debt : 0,
          debtDue: formatBusinessDay(customer.debtDueAt),
          openDue: list
            .filter((o) => !o.closed)
            .reduce((sum, o) => sum + o.remaining, 0),
          canPayOnline,
        },
        orders: list,
      };
    });
  }

  async order(ctx: CustomerAppContext, orderNumber: number, locale: BotLocale) {
    const order = await this.orderRepo.findOne({
      where: {
        companyId: ctx.companyId,
        customerId: ctx.customerId,
        orderNumber,
      },
      relations: ['items', 'items.service', 'customer'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    return withBotLocale(locale, () => {
      const items = [...(order.items ?? [])]
        .sort((a, b) => a.shortId.localeCompare(b.shortId))
        .map((i) => customerItemView(order, i));
      const schedule = customerScheduleFact(order);
      const subtotal = Number(order.subtotalAmount) || 0;
      return {
        ...this.summary(order),
        stages: customerStages(order),
        schedule: schedule ? { label: schedule[0], value: schedule[1] } : null,
        items,
        billing: {
          subtotal,
          discount: orderDiscountTotal(order),
          waived: Number(order.waivedAmount) || 0,
          debtDue:
            order.status === OrderLifecycleStatus.COMPLETED
              ? formatBusinessDay(order.customer?.debtDueAt)
              : null,
        },
      };
    });
  }

  private summary(o: Order) {
    const st = customerFacingStatus(o.status, o.fulfillmentMode);
    const total = Number(o.totalAmount) || 0;
    const paid = Number(o.paidAmount) || 0;
    const waived = Number(o.waivedAmount) || 0;
    const remaining = Math.max(0, total - paid - waived);
    return {
      orderNumber: o.orderNumber,
      createdAt: o.createdAt,
      status: o.status,
      statusTitle: st.title,
      statusHint: st.hint,
      emoji: st.emoji,
      fulfillmentMode: o.fulfillmentMode,
      closed: CLOSED.includes(o.status),
      cancelled: o.status === OrderLifecycleStatus.CANCELLED,
      itemCount: (o.items ?? []).filter((i) => !isTerminalItemStatus(i.itemStatus))
        .length,
      total,
      paid,
      remaining: remaining > 0.5 ? remaining : 0,
    };
  }
}

/** So'rovdagi til — faqat bot tillari, aks holda o'zbekcha. */
export function requestLocale(raw: unknown): BotLocale {
  return isBotLocale(raw) ? raw : 'uz';
}
