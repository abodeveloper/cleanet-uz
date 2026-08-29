import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { NotificationChannel } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Notification } from '../../entities/notification.entity';
import { User } from '../../entities/user.entity';
import { RealtimeStreamService } from '../../common/services/realtime-stream.service';
import { NotificationDispatcher } from './channels/notification-dispatcher.service';
import { PushChannel } from './channels/push.channel';
import { NotificationSettingsService } from './notification-settings.service';
import {
  NotificationTopicKey,
  topicForType,
} from './notification-topics';
import { RoutedNotification, RoutedOutbound } from './notification.types';
import { COPY } from '../telegram-bot/telegram-copy';
import { notificationEmoji } from './notification-emoji';

interface ListParams {
  limit: number;
  cursor?: string;
  unreadOnly?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly stream: RealtimeStreamService,
    private readonly dispatcher: NotificationDispatcher,
    private readonly settings: NotificationSettingsService,
    private readonly push: PushChannel,
  ) {}

  // ---- O'qish (controller) ----

  async list(companyId: string, userId: string, params: ListParams) {
    const where: Record<string, unknown> = {
      companyId,
      recipientId: userId,
    };
    if (params.unreadOnly) {
      where.isRead = false;
    }
    if (params.cursor) {
      where.createdAt = LessThan(new Date(params.cursor));
    }

    const items = await this.repo.find({
      where,
      order: { createdAt: 'DESC' },
      take: params.limit + 1,
    });

    const hasMore = items.length > params.limit;
    const page = hasMore ? items.slice(0, params.limit) : items;
    const nextCursor = hasMore
      ? page[page.length - 1].createdAt.toISOString()
      : null;

    return {
      items: page.map((n) => this.toDto(n)),
      nextCursor,
      unreadCount: await this.unreadCount(companyId, userId),
    };
  }

  unreadCount(companyId: string, userId: string): Promise<number> {
    return this.repo.count({
      where: { companyId, recipientId: userId, isRead: false },
    });
  }

  async markRead(companyId: string, userId: string, id: string) {
    const notification = await this.repo.findOne({
      where: { id, companyId, recipientId: userId },
    });
    if (!notification) {
      throw new NotFoundException('Bildirishnoma topilmadi');
    }
    if (!notification.isRead) {
      notification.isRead = true;
      notification.readAt = new Date();
      await this.repo.save(notification);
    }
    const unreadCount = await this.unreadCount(companyId, userId);
    this.stream.pushToUser(userId, { kind: 'unread', unreadCount });
    return { unreadCount };
  }

  async markAllRead(companyId: string, userId: string) {
    await this.repo.update(
      { companyId, recipientId: userId, isRead: false },
      { isRead: true, readAt: new Date() },
    );
    this.stream.pushToUser(userId, { kind: 'unread', unreadCount: 0 });
    return { unreadCount: 0 };
  }

  // ---- Yozish (listener) ----

  // Router natijasini saqlaydi va yetkazadi. actorId — hodisani yuzaga keltirgan foydalanuvchi
  // (o'ziga bildirishnoma yubormaymiz).
  async deliver(
    companyId: string,
    inApp: RoutedNotification[],
    outbound: RoutedOutbound[],
    actorId?: string | null,
  ): Promise<void> {
    for (const routed of inApp) {
      // Korxona sozlamasi bo'yicha shu tur ichki bildirishnomasi o'chirilgan bo'lsa — o'tkazamiz.
      if (!(await this.settings.isTypeEnabled(companyId, routed.type)))
        continue;
      await this.createInApp(companyId, routed, actorId);
      await this.maybeSendStaffTelegram(companyId, routed, actorId);
    }
    for (const message of outbound) {
      const enabled = await this.settings.isEnabled(
        companyId,
        message.topic as NotificationTopicKey,
        message.channel,
      );
      if (!enabled) continue;
      await this.dispatcher.dispatch({ ...message, companyId });
    }
  }

  /** Xodimda telegram_chat_id va mavzu TELEGRAM yoqilgan bo'lsa — yuboradi. */
  private async maybeSendStaffTelegram(
    companyId: string,
    routed: RoutedNotification,
    actorId?: string | null,
  ): Promise<void> {
    if (actorId && routed.recipientId === actorId) return;
    const topic = topicForType(routed.type);
    if (!topic) return;
    const enabled = await this.settings.isEnabled(
      companyId,
      topic,
      NotificationChannel.TELEGRAM,
    );
    if (!enabled) return;

    const user = await this.userRepo.findOne({
      where: { id: routed.recipientId },
      select: ['id', 'telegramChatId'],
    });
    if (!user?.telegramChatId) return;

    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'name'],
    });
    const body = COPY.notify(
      company?.name ?? null,
      routed.title,
      routed.body,
      notificationEmoji({
        type: routed.type,
        category: routed.category,
        topic,
      }),
    );

    await this.dispatcher.dispatch({
      channel: NotificationChannel.TELEGRAM,
      to: user.telegramChatId,
      text: body,
      companyId,
      meta: {
        recipientId: routed.recipientId,
        type: routed.type,
        topic,
      },
    });
  }

  private async createInApp(
    companyId: string,
    routed: RoutedNotification,
    actorId?: string | null,
  ): Promise<void> {
    // O'z amali uchun bildirishnoma yaratmaymiz.
    if (actorId && routed.recipientId === actorId) return;

    const entity = this.repo.create({
      companyId,
      recipientId: routed.recipientId,
      category: routed.category,
      type: routed.type,
      title: routed.title,
      body: routed.body ?? null,
      data: routed.data ?? null,
      actorId: actorId ?? null,
      isRead: false,
      readAt: null,
    });
    const saved = await this.repo.save(entity);

    const unreadCount = await this.unreadCount(companyId, routed.recipientId);
    this.stream.pushToUser(routed.recipientId, {
      kind: 'notification',
      notification: this.toDto(saved),
      unreadCount,
    });

    await this.sendPush(companyId, routed);
  }

  /**
   * Mobil ilovaga push. SSE faqat ilova ochiq turganda ishlaydi — xodim
   * telefonni cho'ntagiga solganda xabar push orqali yetadi.
   *
   * Mavzu sozlamasi in-app dan alohida: korxona push'ni o'chirib qo'yishi
   * mumkin (`notification-topics.ts` dagi `push` kanali).
   */
  private async sendPush(
    companyId: string,
    routed: RoutedNotification,
  ): Promise<void> {
    const topic = topicForType(routed.type);
    if (topic) {
      const enabled = await this.settings.isEnabled(
        companyId,
        topic,
        NotificationChannel.PUSH,
      );
      if (!enabled) return;
    }

    await this.push.sendToUser(routed.recipientId, {
      title: routed.title,
      body: routed.body,
      data: routed.data,
    });
  }

  private toDto(n: Notification) {
    return {
      id: n.id,
      category: n.category,
      type: n.type,
      title: n.title,
      body: n.body,
      data: n.data,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    };
  }
}
