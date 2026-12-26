import { CustomerFeedService, isFeedDraft } from './customer-feed.service';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { familyChatsFor, type FamilyChat } from '../customer-family/family-chats';
import { familyHeading } from '../customer-family/family-rules';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { NotificationChannel } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Notification } from '../../entities/notification.entity';
import { User } from '../../entities/user.entity';
import { RealtimeStreamService } from '../../common/services/realtime-stream.service';
import { NotificationDispatcher } from './channels/notification-dispatcher.service';
import { PushChannel } from './channels/push.channel';
import { NotificationPreferencesService } from './notification-preferences.service';
import { watchLevelForType, WatchPreferences } from './notification-levels';
import { NotificationSettingsService } from './notification-settings.service';
import {
  NotificationTopicKey,
  topicForType,
} from './notification-topics';
import { RoutedNotification, RoutedOutbound } from './notification.types';
import { asksForOpener, sharedForOperator } from './operator-tab';
import { businessDateKey } from '../../common/utils/business-time.util';
import { COPY, NOTIFY_SEP } from '../telegram-bot/telegram-copy';
import { notificationEmoji } from './notification-emoji';

interface ListParams {
  limit: number;
  cursor?: string;
  unreadOnly?: boolean;
  /** Operator yorlig'i (`operator-tab.ts`). */
  tab?: 'mine' | 'shared';
}

/** Takror qator: bugun nechanchi marta (`timesDay` — biznes kuni). */
const repeatData = (routed: RoutedNotification, times: number) => ({
  ...(routed.data ?? {}),
  times,
  timesDay: businessDateKey(new Date()),
});

/** Yoziladigan qatorning joyi: operator yorlig'i va takror kaliti. */
type InAppPlace = { shared: boolean; repeatKey: string | null };

/**
 * Xodimga havola tugmasi. Telegram faqat https manzilni qabul qiladi — aks
 * holda butun xabar rad etilardi, shuning uchun lokalda tugmasiz ketadi.
 */
export function staffLinkButton(
  routed: Pick<RoutedNotification, 'button' | 'data'>,
): { replyMarkup?: unknown } {
  const base = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');
  const url = routed.data?.url;
  if (!routed.button || typeof url !== 'string' || !url.startsWith('/')) {
    return {};
  }
  if (!base?.startsWith('https://')) return {};
  return {
    replyMarkup: {
      inline_keyboard: [[{ text: routed.button, url: base + url }]],
    },
  };
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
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
    private readonly preferences: NotificationPreferencesService,
    private readonly feed?: CustomerFeedService,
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
    if (params.tab) {
      where.shared = params.tab === 'shared';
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

  /** Qo'ng'iroqcha soni: operatorda «Umumiy» yorlig'i sanalmaydi (boshqada u bo'sh). */
  unreadCount(companyId: string, userId: string): Promise<number> {
    return this.repo.count({
      where: {
        companyId,
        recipientId: userId,
        isRead: false,
        shared: false,
      },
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
  /**
   * `sourceActivityId` — xabarni yuzaga keltirgan jurnal yozuvi. Navbat
   * (outbox) qayta urinsa, shu kalit bo'yicha ichki xabar IKKINCHI marta
   * yozilmaydi (`notifications` dagi qisman unikal indeks).
   */
  async deliver(
    companyId: string,
    inApp: RoutedNotification[],
    outbound: RoutedOutbound[],
    actorId?: string | null,
    sourceActivityId?: string | null,
  ): Promise<void> {
    // Kuzatuvchi nusxalarining egalari — shaxsiy sozlama bir so'rovda.
    const watchPrefs = await this.preferences.forRecipients(
      companyId,
      inApp.filter((r) => r.watch).map((r) => r.recipientId),
    );
    const tabs = await this.operatorTabs(companyId, inApp);
    for (const routed of inApp) {
      // Korxona sozlamasi bo'yicha shu tur ichki bildirishnomasi o'chirilgan bo'lsa — o'tkazamiz.
      if (!(await this.settings.isTypeEnabled(companyId, routed.type)))
        continue;
      // Shaxsiy sozlama — faqat KUZATUVCHI nusxasiga (bajaruvchiniki emas).
      const personal = this.personalChannels(routed, watchPrefs);
      if (!personal.inApp) continue;
      const phone = personal.phone && !routed.quiet;
      const created = await this.createInApp(
        companyId,
        routed,
        tabs.of(routed),
        actorId,
        sourceActivityId,
        phone,
      );
      // Takror urinish yoki yangilangan qator — Telegramga qayta yubormaymiz.
      if (created !== 'new') continue;
      if (phone) {
        await this.maybeSendStaffTelegram(companyId, routed, actorId);
      }
    }
    for (const original of outbound) {
      const enabled = await this.settings.isEnabled(
        companyId,
        original.topic as NotificationTopicKey,
        original.channel,
      );
      if (!enabled) continue;
      const { messages } = await this.withFamilyCopies(companyId, original);
      // Lentani olib ketadigan Telegram xabari yo'q (egasida Telegram yo'q —
      // SMS yoki brauzer mijozi; kuzatuvchilar xabarni o'chirgan) — yozuv shu
      // yerda: Kabinetdagi «Xabarlar» hamma mijozda to'lsin (2026-12-02;
      // ilgari Telegram'siz mijozda bo'sh qolardi).
      const lone = original.meta?.feed;
      const carried = messages.some((m) => isFeedDraft(m.meta?.feed));
      if (!carried && isFeedDraft(lone)) {
        await this.feed?.record(companyId, {
          ...lone,
          dedupeKey: sourceActivityId ? `${sourceActivityId}:card:${lone.kind}` : (lone.dedupeKey ?? null),
        });
      }
      for (const message of messages) {
        // Navbat qayta ursa «Xabarlar» lentasida ikkinchi qator bo'lmasin.
        const feed = message.meta?.feed;
        const meta =
          sourceActivityId && isFeedDraft(feed)
            ? { ...message.meta, feed: { ...feed, dedupeKey: `${sourceActivityId}:${message.to}:${feed.kind}` } }
            : message.meta;
        // Pullik SMS navbat qayta ursa ikkinchi marta ketmasin.
        const smsMeta =
          sourceActivityId && message.channel === NotificationChannel.SMS
            ? { ...meta, smsDedupeKey: `${sourceActivityId}:sms:${message.to}` }
            : meta;
        await this.dispatcher.dispatch({ ...message, meta: smsMeta, companyId });
      }
    }
  }

  /**
   * «Oila a'zosi» — mijozga ketayotgan Telegram xabarining nusxasi kartani
   * kuzatadigan odamlarga ham boradi, boshida kimning kartasi ekani bilan.
   * Egasida Telegram yo'q bo'lsa xabar `to` bo'sh keladi — faqat nusxalar
   * ketadi (egasiga SMS alohida). Nusxada tugma YO'Q: baho va to'lov
   * tugmalari egasining chatiga bog'langan, kuzatuvchi buni Kabinetda qiladi.
   * «Xabarlar» lentasiga yozuv kartaga BITTA — egasining nusxasida, u
   * bo'lmasa birinchi kuzatuvchinikida.
   */
  private async withFamilyCopies(
    companyId: string,
    message: RoutedOutbound,
  ): Promise<{ messages: RoutedOutbound[] }> {
    const own = message.to ? [message] : [];
    const none = { messages: own };
    if (message.channel !== NotificationChannel.TELEGRAM) return none;
    if (message.meta?.audience !== 'customer' || message.meta?.familyNotice) return none;
    const feed = message.meta?.feed;
    const customerId = isFeedDraft(feed)
      ? feed.customerId
      : typeof message.meta?.customerId === 'string'
        ? message.meta.customerId
        : null;
    if (!customerId) return none;
    let chats: FamilyChat[] = [];
    try {
      chats = await familyChatsFor(this.repo.manager, companyId, customerId);
    } catch (err) {
      this.logger.warn(`Oila a'zolari topilmadi: ${(err as Error).message}`);
    }
    const copies = chats
      .filter((c) => !c.muted && c.chatId !== message.to)
      .map((c, i): RoutedOutbound => {
        const textRu = message.meta?.textRu;
        const { replyMarkup: _m, replyMarkupRu: _r, feed: _f, ...rest } = message.meta ?? {};
        return {
          ...message,
          to: c.chatId,
          text: `${familyHeading(c.ownerName, 'uz')}\n\n${message.text}`,
          meta: {
            ...rest,
            family: true,
            ...(typeof textRu === 'string' && textRu
              ? { textRu: `${familyHeading(c.ownerName, 'ru')}\n\n${textRu}` }
              : {}),
            ...(own.length === 0 && i === 0 && isFeedDraft(feed) ? { feed } : {}),
          },
        };
      });
    return { messages: [...own, ...copies] };
  }

  /**
   * Kuzatuvchi nusxasi uchun odamning o'z sozlamasi. Darajasi yo'q tur
   * («faqat siz hal qilasiz») va bajaruvchi nusxasi doim to'liq ketadi.
   */
  private personalChannels(
    routed: RoutedNotification,
    prefs: Map<string, WatchPreferences>,
  ): { inApp: boolean; phone: boolean } {
    if (!routed.watch) return { inApp: true, phone: true };
    const level = watchLevelForType(routed.type);
    const mine = prefs.get(routed.recipientId);
    if (!level || !mine) return { inApp: true, phone: true };
    return mine[level];
  }

  /**
   * Oluvchi operator bo'lsa: «Umumiy» yorlig'imi va takror holat qatorini
   * yangilaydimi. Boshqa rolda ikkalasi ham yo'q — qo'ng'iroqchasi bitta ro'yxat.
   */
  private async operatorTabs(
    companyId: string,
    inApp: RoutedNotification[],
  ): Promise<{ of: (r: RoutedNotification) => InAppPlace }> {
    const asks = inApp.filter((r) => r.watch || r.shared || r.repeatKey);
    const rows: { id: string }[] = asks.length
      ? await this.repo.manager.query(
          `SELECT id FROM users WHERE company_id = $1 AND role = 'operator' AND id = ANY($2)`,
          [companyId, [...new Set(asks.map((r) => r.recipientId))]],
        )
      : [];
    const operators = new Set(rows.map((r) => r.id));
    const orderIds = [
      ...new Set(
        asks
          .filter((r) => operators.has(r.recipientId))
          .filter(asksForOpener)
          .map((r) => r.data.orderId),
      ),
    ];
    const openers: { id: string; opener: string | null }[] = orderIds.length
      ? await this.repo.manager.query(
          `SELECT o.id, u.id AS opener FROM orders o
             LEFT JOIN users u ON u.id = o.operator_id AND u.is_active = true AND u.role = 'operator'
            WHERE o.company_id = $1 AND o.id = ANY($2)`,
          [companyId, orderIds],
        )
      : [];
    const openerOf = new Map(openers.map((o) => [o.id, o.opener]));
    return {
      of: (r) => {
        const operator = operators.has(r.recipientId);
        const orderId = r.data?.orderId;
        const opener =
          typeof orderId === 'string' ? openerOf.get(orderId) : undefined;
        return {
          shared:
            operator &&
            sharedForOperator(
              r,
              opener === undefined
                ? null
                : opener === null
                  ? 'none'
                  : opener === r.recipientId
                    ? 'me'
                    : 'other',
            ),
          repeatKey:
            r.repeatKey && (operator || r.repeatFor === 'all')
              ? r.repeatKey
              : null,
        };
      },
    };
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
        ...staffLinkButton(routed),
      },
    });
  }

  /**
   * Ichki xabarni yozadi (`updated` — takror holat qatori yangilandi). `false` qaytarsa — yozilmadi: yo aktyorning o'z
   * amali, yo shu hodisadan shu odamga allaqachon yozilgan (navbat qayta
   * urinmoqda).
   */
  private async createInApp(
    companyId: string,
    routed: RoutedNotification,
    place: InAppPlace,
    actorId?: string | null,
    sourceActivityId?: string | null,
    phone = true,
  ): Promise<'new' | 'updated' | false> {
    // O'z amali uchun bildirishnoma yaratmaymiz.
    if (actorId && routed.recipientId === actorId) return false;

    if (place.repeatKey) {
      const updated = await this.refreshRepeated(companyId, routed, place);
      if (updated) return 'updated';
    }

    // Manba bo'lsa — takrorlanmaslik bazada hal qilinadi: qayta urinishda
    // `ON CONFLICT DO NOTHING` ishlaydi va hech narsa qo'shilmaydi.
    if (sourceActivityId) {
      const inserted = await this.repo
        .createQueryBuilder()
        .insert()
        .into(Notification)
        .values({
          companyId,
          recipientId: routed.recipientId,
          category: routed.category,
          type: routed.type,
          title: routed.title,
          body: routed.body ?? null,
          // QueryBuilder jsonb ustunni funksiya deb o'qib qolmasin.
          data: (place.repeatKey
            ? repeatData(routed, 1)
            : (routed.data ?? null)) as never,
          actorId: actorId ?? null,
          sourceActivityId,
          ...place,
          isRead: false,
          readAt: null,
        })
        .orIgnore()
        .returning('id')
        .execute();
      const insertedId = (inserted.raw as { id?: string }[] | undefined)?.[0]
        ?.id;
      // Hech narsa qo'shilmadi = shu hodisadan shu odamga allaqachon
      // yozilgan (navbat qayta urinmoqda) — takror xabar bermaymiz.
      if (!insertedId) return false;

      // ENTITY qayta o'qiladi, `returning('*')` ning XOM qatori emas: xom
      // qatorda ustunlar bazadagi nomda (`created_at`) va sana STRING bo'lib
      // keladi, natijada `toDto` dagi `createdAt.toISOString()` yiqilardi.
      // (Bu xato ichki xabar yozilgach yuz berardi: yozuv bazada bor, lekin
      // ekranga uzatish va push ishlamasdi.)
      const saved = await this.repo.findOne({ where: { id: insertedId } });
      if (!saved) return false;
      await this.pushCreated(companyId, routed, saved);
      if (phone) await this.sendPush(companyId, routed);
      return 'new';
    }

    const entity = this.repo.create({
      companyId,
      recipientId: routed.recipientId,
      category: routed.category,
      type: routed.type,
      title: routed.title,
      body: routed.body ?? null,
      data: place.repeatKey ? repeatData(routed, 1) : (routed.data ?? null),
      actorId: actorId ?? null,
      isRead: false,
      readAt: null,
      ...place,
    });
    const saved = await this.repo.save(entity);
    await this.pushCreated(companyId, routed, saved);
    if (phone) await this.sendPush(companyId, routed);
    return 'new';
  }

  /**
   * Takror holat: shu odamdagi oldingi qator yangi matn bilan tepaga chiqadi
   * va yana o'qilmagan bo'ladi. `times` — bugun nechanchi marta. Bir xil gap
   * uch qator bo'lib turganda boshqa xabarlar ko'rinmay qolardi.
   */
  private async refreshRepeated(
    companyId: string,
    routed: RoutedNotification,
    place: InAppPlace,
  ): Promise<boolean> {
    const last = await this.repo.findOne({
      where: {
        companyId,
        recipientId: routed.recipientId,
        repeatKey: place.repeatKey!,
      },
      order: { createdAt: 'DESC' },
    });
    if (!last) return false;
    const seen = Number(last.data?.times) || 1;
    await this.repo
      .createQueryBuilder()
      .update()
      .set({
        type: routed.type,
        category: routed.category,
        title: routed.title,
        body: routed.body ?? null,
        data: repeatData(
          routed,
          last.data?.timesDay === businessDateKey(new Date()) ? seen + 1 : 1,
        ) as never,
        shared: place.shared,
        // Baza soati: ustun mintaqasiz, brauzerga ketadigan vaqt siljimasin.
        createdAt: () => 'now()',
        isRead: false,
        readAt: null,
      })
      .where('id = :id', { id: last.id })
      .execute();
    const saved = await this.repo.findOneOrFail({ where: { id: last.id } });
    await this.pushCreated(companyId, { ...routed, quiet: true }, saved);
    return true;
  }

  /** Yangi xabarni ochiq oynaga (SSE) uzatadi va o'qilmaganlar sonini yangilaydi. */
  private async pushCreated(
    companyId: string,
    routed: RoutedNotification,
    saved: Notification,
  ): Promise<void> {
    const unreadCount = await this.unreadCount(companyId, routed.recipientId);
    this.stream.pushToUser(routed.recipientId, {
      kind: 'notification',
      notification: this.toDto(saved),
      unreadCount,
      // Kuzatuvchi nusxasi: ekran jiringlamaydi, ishni boshqa odam qiladi.
      ...(routed.watch ? { watch: true } : {}),
      // «Umumiy» va yangilangan xabar oynacha chiqarmaydi — ro'yxatda turadi.
      ...(routed.quiet || saved.shared ? { quiet: true } : {}),
    });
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
      // Push matnida « · » — ichki ajratgich; har fakt o‘z qatorida.
      body: routed.body?.split(NOTIFY_SEP).join('\n') ?? null,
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
      shared: n.shared ?? false,
      createdAt: n.createdAt.toISOString(),
    };
  }
}
