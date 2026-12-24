import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { OrderLifecycleStatus, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { TelegramChatMessage } from '../../entities/telegram-chat-message.entity';
import { User } from '../../entities/user.entity';
import { companyHasCustomerBot } from '../companies/company-telegram.util';
import { TelegramApiService } from './telegram-api.service';
import { CUSTOMER_COPY } from './telegram-customer-copy';
import { TelegramCustomerFlowService } from './telegram-customer-flow.service';
import { withBotLocale } from './telegram-locale';

export const STAFF_TO_CUSTOMER_MAX = 500;
const OPEN = Not(
  In([OrderLifecycleStatus.COMPLETED, OrderLifecycleStatus.CANCELLED]),
);
/** Faqat O'ZIGA tayinlangan ochiq buyurtmaning mijoziga yozadiganlar. */
export const FIELD_WRITERS: readonly UserRole[] = [
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
];

/**
 * Xodim mijozga BIR gap yetkazadi: «mijozga ayt, 10 daqiqada boraman».
 * Korxona boti orqali (bepul), kim yozgani ko'rinib turadi. SMS rad etildi:
 * erkin matn Eskiz shablonisiz ketmaydi. Bot ulanmagan bo'lsa — qo'ng'iroq.
 */
@Injectable()
export class StaffToCustomerService {
  constructor(
    private readonly api: TelegramApiService,
    private readonly flow: TelegramCustomerFlowService,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(TelegramChatMessage)
    private readonly messages: Repository<TelegramChatMessage>,
  ) {}

  /**
   * Dala xodimining HOZIRGI mijozlari. Olib kelgan haydovchi buyurtma tsexga
   * o'tgach u bilan bog'liq emas — mijoz bilan yetkazuvchi gaplashadi.
   */
  ownOrders(user: AuthUser): Promise<Order[]> {
    const base = { companyId: user.companyId! };
    return this.orders.find({
      where: [
        {
          ...base,
          driverId: user.userId,
          status: In([
            OrderLifecycleStatus.PENDING,
            OrderLifecycleStatus.IN_TRANSIT,
            OrderLifecycleStatus.PENDING_INTAKE,
          ]),
        },
        { ...base, deliveryDriverId: user.userId, status: OPEN },
        { ...base, onSiteWasherId: user.userId, status: OPEN },
      ],
      relations: ['customer'],
      order: { orderNumber: 'ASC' },
      take: 200,
    });
  }

  /** Nega yuborib bo'lmaydi — `null` bo'lsa mumkin. */
  async blockReason(
    companyId: string,
    customerId: string,
  ): Promise<string | null> {
    const [company, customer] = await Promise.all([
      this.company(companyId),
      this.customer(companyId, customerId),
    ]);
    if (!companyHasCustomerBot(company)) {
      return 'Korxonaning mijoz boti ulanmagan, xabar yuborib bo‘lmaydi. Mijozga qo‘ng‘iroq qiling';
    }
    if (!customer) return 'Mijoz topilmadi';
    return customer.telegramChatId
      ? null
      : `${customer.fullName} korxona botiga ulanmagan, xabar yetib bormaydi. Qo‘ng‘iroq qiling`;
  }

  async send(
    input: { customerId: string; orderId?: string; text: string },
    user: AuthUser,
  ): Promise<string> {
    const companyId = user.companyId!;
    // Buyurtma taklifdan keyin boshqa haydovchiga o'tgan bo'lishi mumkin.
    if (
      FIELD_WRITERS.includes(user.role) &&
      !(await this.ownOrders(user)).some(
        (o) => o.customerId === input.customerId,
      )
    ) {
      throw new ForbiddenException('Bu mijozning buyurtmasi sizda emas');
    }
    const reason = await this.blockReason(companyId, input.customerId);
    if (reason) throw new BadRequestException(reason);
    const [company, customer, order, sender] = await Promise.all([
      this.company(companyId),
      this.customer(companyId, input.customerId),
      input.orderId
        ? this.orders.findOne({
            where: { id: input.orderId, companyId },
            select: ['id', 'orderNumber'],
          })
        : null,
      this.users.findOne({
        where: { id: user.userId },
        select: ['id', 'fullName'],
      }),
    ]);
    const chatId = customer!.telegramChatId!;
    const locale = (await this.flow.storedLocale(chatId)) ?? 'uz';
    const text = input.text.slice(0, STAFF_TO_CUSTOMER_MAX);
    const ok = await withBotLocale(locale, () =>
      this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.staffMessage({
          role: user.role,
          name: sender?.fullName ?? null,
          text,
          orderNumber: order?.orderNumber ?? null,
        }),
        { token: company!.telegramBotToken!.trim() },
      ),
    );
    if (!ok) {
      throw new BadRequestException(
        'Telegram xabarni qabul qilmadi. Mijoz botni to‘xtatgan bo‘lishi mumkin, qo‘ng‘iroq qiling',
      );
    }
    // Yozishmada ko'rinsin va AI eslasin. Murojaatga BIRIKTIRILMAYDI: aks
    // holda «suhbatni operator olgan» sanalib, AI mijozga javob bermay qo'yardi.
    await this.messages.save(
      this.messages.create({
        companyId,
        chatId,
        direction: 'out',
        text,
        sentAt: new Date(),
        requestId: null,
        sentById: user.userId,
      }),
    );
    return customer!.fullName;
  }

  private company(id: string) {
    return this.companies.findOne({
      where: { id },
      select: ['id', 'telegramBotToken', 'telegramBotUsername'],
    });
  }

  private customer(companyId: string, id: string) {
    return this.customers.findOne({
      where: { id, companyId, isActive: true },
      select: ['id', 'fullName', 'telegramChatId'],
    });
  }
}
