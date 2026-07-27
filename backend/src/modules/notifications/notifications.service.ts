import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { Notification } from '../../entities/notification.entity';
import { NotificationStreamService } from './notification-stream.service';
import { NotificationDispatcher } from './channels/notification-dispatcher.service';
import { NotificationSettingsService } from './notification-settings.service';
import { NotificationTopicKey } from './notification-topics';
import { RoutedNotification, RoutedOutbound } from './notification.types';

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
    private readonly stream: NotificationStreamService,
    private readonly dispatcher: NotificationDispatcher,
    private readonly settings: NotificationSettingsService,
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
    this.stream.push(userId, { kind: 'unread', unreadCount });
    return { unreadCount };
  }

  async markAllRead(companyId: string, userId: string) {
    await this.repo.update(
      { companyId, recipientId: userId, isRead: false },
      { isRead: true, readAt: new Date() },
    );
    this.stream.push(userId, { kind: 'unread', unreadCount: 0 });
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
    this.stream.push(routed.recipientId, {
      kind: 'notification',
      notification: this.toDto(saved),
      unreadCount,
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
