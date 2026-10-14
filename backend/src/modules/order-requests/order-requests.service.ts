import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { NotificationChannel, OrderFulfillmentMode } from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import {
  CustomerOrderRequest,
  type OrderRequestStatus,
} from '../../entities/customer-order-request.entity';
import { Order } from '../../entities/order.entity';
import { notificationEmoji } from '../notifications/notification-emoji';
import { NotificationsService } from '../notifications/notifications.service';
import { COPY } from '../telegram-bot/telegram-copy';
import type {
  OrderRequestsQueryDto,
  RejectOrderRequestDto,
} from './dto/order-request.dto';

const CLOSED: OrderRequestStatus[] = ['converted', 'rejected', 'cancelled'];

/**
 * «Botdan so'rovlar» — mijoz Telegram botdan yuborgan buyurtma so'rovlari.
 *
 * So'rovning hayoti: `pending` → (operator qo'ng'iroq qilib buyurtma
 * ochadi) `converted` | (operator rad etadi, sabab bilan) `rejected` |
 * (mijoz botda bekor qiladi) `cancelled`. Buyurtma ochilishi bilan
 * konversiya O'ZI bo'ladi (`convertForOrder`, navbat handler'idan):
 * operator so'rov sahifasiga qaytib «bajarildi» deb belgilashi shart emas.
 */
@Injectable()
export class OrderRequestsService {
  constructor(
    @InjectRepository(CustomerOrderRequest)
    private readonly repo: Repository<CustomerOrderRequest>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly tenantService: TenantService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(query: OrderRequestsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const view = query.view ?? 'open';
    const { page, limit, skip } = resolvePagination(query);
    const [items, total] = await this.repo.findAndCount({
      where: {
        companyId,
        status: view === 'open' ? 'pending' : In(CLOSED),
      },
      relations: { customer: true, order: true, handledBy: true },
      // Yangilar — ENG ESKISI tepada (kutib qolgan mijoz birinchi);
      // ko'rib chiqilganlar — eng so'nggisi tepada.
      order: view === 'open' ? { createdAt: 'ASC' } : { updatedAt: 'DESC' },
      skip,
      take: limit,
    });
    return {
      ...buildPaginatedResult(
        items.map((r) => this.toView(r)),
        total,
        page,
        limit,
      ),
      counts: await this.counts(),
    };
  }

  async counts(): Promise<{ open: number; closed: number }> {
    const companyId = this.tenantService.requireCompanyId();
    const [open, closed] = await Promise.all([
      this.repo.count({ where: { companyId, status: 'pending' } }),
      this.repo.count({ where: { companyId, status: In(CLOSED) } }),
    ]);
    return { open, closed };
  }

  async reject(id: string, dto: RejectOrderRequestDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const res = await this.repo.update(
      { id, companyId, status: 'pending' },
      {
        status: 'rejected',
        rejectReason: dto.reason.trim(),
        handledById: user.userId,
        handledAt: new Date(),
      },
    );
    if (!res.affected) {
      throw new NotFoundException(
        "So'rov topilmadi yoki allaqachon ko'rib chiqilgan",
      );
    }
    return { ok: true };
  }

  /**
   * Mijozga buyurtma ochilganda uning eng eski ochiq so'rovini yopadi va
   * mijozga botda xabar beradi. IDEMPOTENT: shu buyurtmaga bog'langan
   * so'rov bo'lsa hech narsa qilinmaydi (navbat qayta yetkazishi mumkin).
   */
  async convertForOrder(order: Order): Promise<void> {
    if (!order.customerId) return;
    const already = await this.repo.findOne({
      where: { companyId: order.companyId, orderId: order.id },
      select: ['id'],
    });
    if (already) return;
    const pending = await this.repo.findOne({
      where: {
        companyId: order.companyId,
        customerId: order.customerId,
        status: 'pending',
      },
      order: { createdAt: 'ASC' },
    });
    if (!pending) return;
    const res = await this.repo.update(
      { id: pending.id, status: 'pending' },
      {
        status: 'converted',
        orderId: order.id,
        handledById: order.operatorId ?? null,
        handledAt: new Date(),
      },
    );
    if (!res.affected) return;
    await this.notifyCustomerOrderOpened(order);
  }

  /**
   * Mijoz so'rovi buyurtmaga aylandi — botda xabar. Busiz mijoz so'rovi
   * qayerda ekanini bilmay qolardi (botdagi so'rov kartasi yo'qoladi).
   */
  private async notifyCustomerOrderOpened(order: Order): Promise<void> {
    const chatId = order.customer?.telegramChatId;
    if (!chatId) return;
    const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    const topic = onSite ? 'customer_onsite_visit' : 'customer_pickup';
    const n = order.orderNumber;
    const company = await this.companyRepo.findOne({
      where: { id: order.companyId },
      select: ['id', 'name'],
    });
    const card = (text: string) =>
      COPY.notify(
        company?.name ?? null,
        text,
        null,
        notificationEmoji({ topic }),
      );
    await this.notifications.deliver(
      order.companyId,
      [],
      [
        {
          channel: NotificationChannel.TELEGRAM,
          topic,
          to: chatId,
          text: card(
            `So'rovingiz bo'yicha #${n} buyurtma ochildi. Holatini «Buyurtmalarim» da kuzating.`,
          ),
          meta: {
            orderId: order.id,
            orderNumber: n,
            audience: 'customer',
            textRu: card(
              `По вашей заявке оформлен заказ #${n}. Статус — в «Мои заказы».`,
            ),
          },
        },
      ],
    );
  }

  private toView(r: CustomerOrderRequest) {
    const lat = r.locationLat != null ? Number(r.locationLat) : null;
    const lng = r.locationLng != null ? Number(r.locationLng) : null;
    return {
      id: r.id,
      status: r.status,
      source: r.source,
      createdAt: r.createdAt,
      fulfillmentMode: r.fulfillmentMode,
      services: r.services ?? [],
      location:
        lat != null &&
        lng != null &&
        Number.isFinite(lat) &&
        Number.isFinite(lng)
          ? { lat, lng }
          : null,
      addressText: r.addressText,
      preferredWhen: r.preferredWhen,
      comment: r.comment,
      rejectReason: r.rejectReason,
      handledAt: r.handledAt,
      handledBy: r.handledBy
        ? { id: r.handledBy.id, fullName: r.handledBy.fullName }
        : null,
      order: r.order
        ? { id: r.order.id, orderNumber: r.order.orderNumber }
        : null,
      customer: r.customer
        ? {
            id: r.customer.id,
            fullName: r.customer.fullName,
            phoneNumber: r.customer.phoneNumber,
            address: r.customer.address,
            // Bot orqali YANGI yozilgan mijoz — operator «bu kim?» deb
            // eski buyurtmalarini izlamasin.
            isNew: r.newCustomer,
          }
        : null,
    };
  }
}
