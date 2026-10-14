import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  CustomerFollowUpStatus,
  CustomerSource,
  FollowUpKind,
  NotificationCategory,
  OrderFulfillmentMode,
  UserRole,
} from '../../common/enums';
import { Customer } from '../../entities/customer.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import {
  CustomerLocationSource,
  CustomerLocationUpdate,
} from '../../entities/customer-location-update.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { uzPhoneLocalDigits } from './telegram.types';

/**
 * Botdan kelgan buyurtma so'rovi `reasonCategory` belgisi. Operator
 * navbatida («Rejalashtirilgan qo'ng'iroqlar») shu belgi bilan ajralib
 * turadi; buyurtma ochilganda oddiy sotuv qo'ng'irog'idek o'zi yopiladi
 * (`SalesFollowUpConversionHandler`).
 */
export const BOT_REQUEST_REASON = 'bot_request';

export type BotRequestWhen = 'today' | 'tomorrow' | 'agree';

export type BotOrderRequestInput = {
  companyId: string;
  chatId: string;
  /** Bog'langan mijoz. Bo'lmasa — `phone` + `fullName` bilan topiladi/yaratiladi. */
  customerId: string | null;
  phone: string;
  fullName: string;
  telegramUsername: string | null;
  fulfillmentMode: OrderFulfillmentMode | null;
  serviceNames: string[];
  location: { lat: number; lng: number } | null;
  addressText: string | null;
  when: BotRequestWhen;
  comment: string | null;
};

export type BotOrderRequestResult =
  | { ok: true; followUpId: string; customerId: string }
  | { ok: false; reason: 'pending'; since: Date };

const WHEN_UZ: Record<BotRequestWhen, string> = {
  today: 'Bugun',
  tomorrow: 'Ertaga',
  agree: 'Operator bilan kelishadi',
};

/**
 * Operator navbatidagi izoh — XODIM o'qiydi, shuning uchun o'zbekcha va
 * mijoz tilidan qat'i nazar bir xil. `·` bilan ajratilgan faktlar
 * (bildirishnoma matni bilan bir xil shakl).
 */
export function botRequestNotes(input: {
  fulfillmentMode: OrderFulfillmentMode | null;
  serviceNames: string[];
  when: BotRequestWhen;
  location: boolean;
  addressText: string | null;
  comment: string | null;
}): string {
  const parts = ['Telegram botdan buyurtma so‘rovi'];
  if (input.fulfillmentMode) {
    parts.push(
      `Bajarish: ${input.fulfillmentMode === OrderFulfillmentMode.ON_SITE ? 'joyida yuvish' : 'sexda yuvish'}`,
    );
  }
  parts.push(
    `Xizmatlar: ${input.serviceNames.length ? input.serviceNames.join(', ') : 'mijoz bilmaydi'}`,
  );
  parts.push(`Qulay vaqt: ${WHEN_UZ[input.when]}`);
  if (input.addressText) parts.push(`Manzil: ${input.addressText}`);
  else if (input.location) parts.push('Manzil: lokatsiya yuborilgan');
  if (input.comment) parts.push(`Izoh: ${input.comment}`);
  return parts.join(' · ');
}

@Injectable()
export class CustomerBotRequestService {
  private readonly logger = new Logger(CustomerBotRequestService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CustomerFollowUp)
    private readonly followUpRepo: Repository<CustomerFollowUp>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /** Mijozning hali ko'rilmagan bot so'rovi — takror so'rovni to'sish uchun. */
  async pendingRequest(
    companyId: string,
    customerId: string,
  ): Promise<CustomerFollowUp | null> {
    return this.followUpRepo.findOne({
      where: {
        companyId,
        customerId,
        kind: FollowUpKind.SALES,
        status: CustomerFollowUpStatus.PENDING,
        reasonCategory: BOT_REQUEST_REASON,
      },
      order: { createdAt: 'DESC' },
    });
  }

  async submit(input: BotOrderRequestInput): Promise<BotOrderRequestResult> {
    const result = await this.dataSource.transaction(async (manager) => {
      const { customer, isNew } = await this.resolveCustomer(manager, input);

      // Bitta ochiq so'rov yetarli: ikkinchisi operator navbatida dublikat
      // bo'lib, bir mijozga ikki marta qo'ng'iroq qilinardi.
      const pending = await manager.findOne(CustomerFollowUp, {
        where: {
          companyId: input.companyId,
          customerId: customer.id,
          kind: FollowUpKind.SALES,
          status: CustomerFollowUpStatus.PENDING,
          reasonCategory: BOT_REQUEST_REASON,
        },
      });
      if (pending) {
        return {
          ok: false as const,
          reason: 'pending' as const,
          since: pending.createdAt,
        };
      }

      if (input.location) {
        customer.locationLat = input.location.lat.toFixed(7);
        customer.locationLng = input.location.lng.toFixed(7);
        await manager.save(customer);
        await manager.save(
          manager.create(CustomerLocationUpdate, {
            companyId: input.companyId,
            customerId: customer.id,
            locationLat: customer.locationLat,
            locationLng: customer.locationLng,
            source: CustomerLocationSource.TELEGRAM_CUSTOMER,
            actorUserId: null,
          }),
        );
      }
      if (input.addressText && !customer.address?.trim()) {
        customer.address = input.addressText;
        await manager.save(customer);
      }

      // Darhol: mijoz hozir kutib turibdi, navbatda «bugun» bo'lib chiqsin.
      const followUp = await manager.save(
        manager.create(CustomerFollowUp, {
          companyId: input.companyId,
          customerId: customer.id,
          operatorId: null,
          kind: FollowUpKind.SALES,
          scheduledAt: new Date(),
          status: CustomerFollowUpStatus.PENDING,
          reasonCategory: BOT_REQUEST_REASON,
          notes: botRequestNotes({
            fulfillmentMode: input.fulfillmentMode,
            serviceNames: input.serviceNames,
            when: input.when,
            location: Boolean(input.location),
            addressText: input.addressText,
            comment: input.comment,
          }),
        }),
      );
      return {
        ok: true as const,
        followUpId: followUp.id,
        customerId: customer.id,
        customerName: customer.fullName,
        customerPhone: customer.phoneNumber,
        isNew,
      };
    });

    if (!result.ok) return result;

    // Xabar yiqilsa so'rov baribir navbatda turadi — amalni yiqitmaymiz.
    try {
      await this.notifyStaff(input, result);
    } catch (err) {
      this.logger.warn(`Bot so'rovi xabari yuborilmadi: ${String(err)}`);
    }
    return {
      ok: true,
      followUpId: result.followUpId,
      customerId: result.customerId,
    };
  }

  /**
   * Bog'langan mijoz → o'zi. Aks holda telefon bo'yicha (bazada bor, lekin
   * botga hali bog'lanmagan) → topilgani; yo'q bo'lsa YANGI mijoz.
   *
   * Yangi mijoz faqat Telegram «Kontaktni ulashish» bilan kelgan raqamdan
   * yaratiladi (oqim buni talab qiladi): yozib yuborilgan raqam birovniki
   * bo'lishi mumkin va begona odam nomidan buyurtma ochilardi.
   */
  private async resolveCustomer(
    manager: DataSource['manager'],
    input: BotOrderRequestInput,
  ): Promise<{ customer: Customer; isNew: boolean }> {
    if (input.customerId) {
      const linked = await manager.findOne(Customer, {
        where: { id: input.customerId, companyId: input.companyId },
      });
      if (linked) return { customer: linked, isNew: false };
    }

    const local = uzPhoneLocalDigits(input.phone);
    const existing = local
      ? await manager
          .createQueryBuilder(Customer, 'c')
          .where('c.companyId = :companyId', { companyId: input.companyId })
          .andWhere(
            `RIGHT(regexp_replace(COALESCE("c"."phone_number", ''), '\\D', '', 'g'), 9) = :local`,
            { local },
          )
          .getOne()
      : null;

    const chatTaken = await manager.findOne(Customer, {
      where: { telegramChatId: input.chatId },
      select: ['id'],
    });
    const linkChat = (c: Customer) => {
      if (!chatTaken || chatTaken.id === c.id) {
        c.telegramChatId = input.chatId;
        c.telegramLinkedPhone = input.phone;
        if (input.telegramUsername) c.telegramUsername = input.telegramUsername;
      }
    };

    if (existing) {
      linkChat(existing);
      return { customer: await manager.save(existing), isNew: false };
    }

    const created = manager.create(Customer, {
      companyId: input.companyId,
      fullName: input.fullName.trim().slice(0, 255),
      phoneNumber: input.phone,
      source: CustomerSource.TELEGRAM,
      sourceNote: 'Telegram bot',
    });
    linkChat(created);
    return { customer: await manager.save(created), isNew: true };
  }

  private async notifyStaff(
    input: BotOrderRequestInput,
    created: {
      followUpId: string;
      customerId: string;
      customerName: string;
      customerPhone: string;
      isNew: boolean;
    },
  ) {
    const operators = await this.recipients.byRole(
      input.companyId,
      UserRole.OPERATOR,
    );
    const supervisors = await this.recipients.byRoles(input.companyId, [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
    ]);
    // Operator yo'q korxonada qo'ng'iroqni rahbar o'zi qiladi — unda
    // bajaruvchi nusxa (kuzatuvchi belgisisiz) ketadi.
    const doers = operators.length ? operators : supervisors;
    const watchers = operators.length
      ? supervisors.filter((id) => !operators.includes(id))
      : [];

    const body = [
      `Mijoz: ${created.customerName}`,
      `Tel: ${created.customerPhone}`,
      ...(input.serviceNames.length
        ? [`Xizmatlar: ${input.serviceNames.join(', ')}`]
        : []),
      `Qulay vaqt: ${WHEN_UZ[input.when]}`,
      "Qo'ng'iroq qilib buyurtma oching",
    ].join(' · ');

    const base = {
      category: NotificationCategory.SYSTEM,
      type: 'bot_order_request',
      title: created.isNew
        ? 'Botdan yangi mijoz buyurtma so‘radi'
        : 'Botdan buyurtma so‘rovi',
      body,
      data: {
        customerId: created.customerId,
        followUpId: created.followUpId,
        url: '/follow-ups/scheduled',
        msg: created.isNew ? 'bot_order_request_new' : 'bot_order_request',
        customerName: created.customerName,
        phone: created.customerPhone,
        // Kod yuboriladi, matni foydalanuvchi tilida (`render-notification`).
        botWhen: input.when,
        ...(input.serviceNames.length
          ? { services: input.serviceNames.join(', ') }
          : {}),
      },
    } satisfies Omit<RoutedNotification, 'recipientId'>;

    const inApp: RoutedNotification[] = [
      ...doers.map((recipientId) => ({ recipientId, ...base })),
      ...watchers.map((recipientId) => ({ recipientId, ...base, watch: true })),
    ];
    if (inApp.length) {
      await this.notifications.deliver(input.companyId, inApp, [], null);
    }
  }
}
