import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderLifecycleStatus,
  UserRole,
} from '../../common/enums';
import { TenantContext } from '../../common/context/tenant.context';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { User } from '../../entities/user.entity';
import { OrdersService } from '../orders/orders.service';
import { OrderOnSiteService } from '../orders/order-on-site.service';
import { TelegramApiService } from './telegram-api.service';
import {
  bullet,
  COPY,
  esc,
  line,
  muted,
  title,
} from './telegram-copy';
import { statusLabel } from './telegram-order-format';

type OnSiteTaskRow = {
  id: string;
  orderNumber: number;
  status: OrderLifecycleStatus | string;
  onSiteNote?: string | null;
  onSiteScheduledAt?: Date | string | null;
  onSiteWasherId?: string | null;
  isAssignedToMe?: boolean;
  isLead?: boolean;
  isMyWash?: boolean;
  items?: { id: string }[];
  itemCount?: number;
  customer?: {
    fullName?: string | null;
    phoneNumber?: string | null;
    address?: string | null;
    locationLat?: string | null;
    locationLng?: string | null;
  } | null;
};

@Injectable()
export class TelegramOnSiteTasksService {
  private readonly logger = new Logger(TelegramOnSiteTasksService.name);

  constructor(
    private readonly ordersService: OrdersService,
    // Joyida yuvish vazifalari alohida servisda (`order-on-site.service.ts`).
    private readonly onSiteService: OrderOnSiteService,
    private readonly api: TelegramApiService,
    private readonly config: ConfigService,
  ) {}

  isOnSiteWasher(staff: User | null | undefined): boolean {
    return staff?.role === UserRole.ON_SITE_WASHER;
  }

  webTasksUrl(): string {
    const base = (
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:5173'
    ).replace(/\/$/, '');
    return `${base}/tasks`;
  }

  private asAuthUser(staff: User): AuthUser {
    return {
      userId: staff.id,
      sub: staff.id,
      companyId: staff.companyId,
      role: staff.role,
      fullName: staff.fullName,
    };
  }

  private async withTenant<T>(staff: User, fn: () => Promise<T>): Promise<T> {
    return TenantContext.run(
      {
        companyId: staff.companyId,
        userId: staff.id,
        role: staff.role,
      },
      fn,
    );
  }

  private errorMessage(err: unknown): string {
    if (err instanceof HttpException) {
      const res = err.getResponse();
      if (typeof res === 'string') return res;
      if (typeof res === 'object' && res !== null && 'message' in res) {
        const msg = (res as { message: string | string[] }).message;
        return Array.isArray(msg) ? msg.join(', ') : String(msg);
      }
    }
    if (err instanceof Error) return err.message;
    return 'Xatolik yuz berdi';
  }

  private formatTaskLine(task: OnSiteTaskRow): string {
    const name = task.customer?.fullName?.trim() || 'Mijoz';
    const when = task.onSiteScheduledAt
      ? new Date(task.onSiteScheduledAt).toLocaleString('uz-UZ', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : null;
    const parts = [
      `#${task.orderNumber}`,
      statusLabel(String(task.status)),
      name,
    ];
    if (when) parts.push(when);
    return parts.join(' · ');
  }

  private formatTaskCard(task: OnSiteTaskRow): string {
    const c = task.customer;
    const lines = [
      title('🧺', `Joyida #${task.orderNumber}`),
      '',
      line('Holat', statusLabel(String(task.status))),
      line('Mijoz', c?.fullName?.trim() || '—'),
      line('Telefon', c?.phoneNumber?.trim() || '—'),
    ];
    if (c?.address?.trim()) lines.push(line('Manzil', c.address.trim()));
    if (task.onSiteScheduledAt) {
      lines.push(
        line(
          'Vaqt',
          new Date(task.onSiteScheduledAt).toLocaleString('uz-UZ'),
        ),
      );
    }
    if (task.onSiteNote?.trim()) {
      lines.push(line('Izoh', task.onSiteNote.trim()));
    }
    lines.push('', muted('Batafsil — web /tasks'));
    return lines.join('\n');
  }

  private actionButtons(task: OnSiteTaskRow): {
    text: string;
    callback_data?: string;
    url?: string;
  }[][] {
    const rows: { text: string; callback_data?: string; url?: string }[][] = [];
    const status = String(task.status);
    const mine = Boolean(
      task.isAssignedToMe || task.isLead || task.isMyWash,
    );

    if (status === OrderLifecycleStatus.PENDING && !mine) {
      rows.push([{ text: '✅ Olish', callback_data: `os_claim:${task.id}` }]);
    }
    if (status === OrderLifecycleStatus.PENDING && mine) {
      rows.push([
        { text: "🚗 Yo'ldaman", callback_data: `os_route:${task.id}` },
      ]);
      rows.push([
        {
          text: '↩ Egallashni bekor',
          callback_data: `os_release:${task.id}`,
        },
      ]);
    }
    if (status === OrderLifecycleStatus.IN_TRANSIT && mine) {
      rows.push([
        {
          text: '📍 Yetib keldik',
          callback_data: `os_arrive:${task.id}`,
        },
      ]);
      rows.push([
        {
          text: '↩ Yo‘ldani bekor',
          callback_data: `os_unroute:${task.id}`,
        },
      ]);
    }
    const hasItems =
      (task.items?.length ?? task.itemCount ?? 0) > 0;
    if (status === OrderLifecycleStatus.WASHING && mine && hasItems) {
      rows.push([
        { text: '✔️ Tugatish', callback_data: `os_done:${task.id}` },
      ]);
    }

    const mapsLat = cLat(task);
    const mapsLng = cLng(task);
    if (mapsLat != null && mapsLng != null) {
      rows.push([
        {
          text: '🧭 Google Maps',
          url: `https://www.google.com/maps?q=${mapsLat},${mapsLng}`,
        },
      ]);
    }

    rows.push([{ text: '🌐 /tasks', url: this.webTasksUrl() }]);
    return rows;
  }

  async sendPool(chatId: string, staff: User): Promise<void> {
    if (!this.isOnSiteWasher(staff)) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.api.staffReplyKeyboard(staff.role),
      });
      return;
    }

    try {
      const result = await this.withTenant(staff, () =>
        this.onSiteService.findMyOnSiteTasks(this.asAuthUser(staff), {
          phase: 'on_site',
          stage: 'pool',
          limit: 8,
          page: 1,
        }),
      );
      const tasks = (result.data ?? []) as OnSiteTaskRow[];
      if (!tasks.length) {
        await this.api.sendMessage(chatId, COPY.onSitePoolEmpty(), {
          replyMarkup: this.api.inlineKeyboard([
            [{ text: '🌐 /tasks', url: this.webTasksUrl() }],
          ]),
        });
        return;
      }

      await this.api.sendMessage(
        chatId,
        [
          title('📋', 'Ochiq navbat (joyida)'),
          '',
          ...tasks.map((t) => bullet(this.formatTaskLine(t))),
          '',
          muted('Buyurtmani olish uchun tugmani bosing.'),
        ].join('\n'),
      );

      for (const task of tasks.slice(0, 5)) {
        await this.api.sendMessage(chatId, this.formatTaskCard(task), {
          replyMarkup: this.api.inlineKeyboard(this.actionButtons(task)),
        });
      }
    } catch (err) {
      this.logger.warn(`onSite pool: ${String(err)}`);
      await this.api.sendMessage(chatId, esc(this.errorMessage(err)));
    }
  }

  async sendMyTasks(chatId: string, staff: User): Promise<void> {
    if (!this.isOnSiteWasher(staff)) {
      await this.api.sendMessage(chatId, COPY.featureDenied(), {
        replyMarkup: this.api.staffReplyKeyboard(staff.role),
      });
      return;
    }

    try {
      const auth = this.asAuthUser(staff);
      const [assigned, enRoute, working] = await this.withTenant(
        staff,
        async () => {
          const common = { phase: 'on_site' as const, limit: 8, page: 1 };
          return Promise.all([
            this.onSiteService.findMyOnSiteTasks(auth, {
              ...common,
              stage: 'assigned',
            }),
            this.onSiteService.findMyOnSiteTasks(auth, {
              ...common,
              stage: 'en_route',
            }),
            this.onSiteService.findMyOnSiteTasks(auth, {
              ...common,
              stage: 'working',
            }),
          ]);
        },
      );

      const workingMine = ((working.data ?? []) as OnSiteTaskRow[]).filter(
        (t) =>
          t.onSiteWasherId === staff.id ||
          t.isAssignedToMe ||
          t.isLead ||
          t.isMyWash,
      );

      const tasks: OnSiteTaskRow[] = [
        ...((assigned.data ?? []) as OnSiteTaskRow[]),
        ...((enRoute.data ?? []) as OnSiteTaskRow[]),
        ...workingMine,
      ];

      // Deduplicate by id
      const seen = new Set<string>();
      const unique = tasks.filter((t) => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });

      if (!unique.length) {
        await this.api.sendMessage(chatId, COPY.onSiteMyTasksEmpty(), {
          replyMarkup: this.api.inlineKeyboard([
            [{ text: '📋 Ochiq navbat', callback_data: 'os_pool' }],
            [{ text: '🌐 /tasks', url: this.webTasksUrl() }],
          ]),
        });
        return;
      }

      await this.api.sendMessage(
        chatId,
        [
          title('🧺', 'Mening joyida vazifalarim'),
          '',
          ...unique.map((t) => bullet(this.formatTaskLine(t))),
          '',
          muted('Amallar — kartadagi tugmalar yoki web /tasks.'),
        ].join('\n'),
      );

      for (const task of unique.slice(0, 5)) {
        await this.api.sendMessage(chatId, this.formatTaskCard(task), {
          replyMarkup: this.api.inlineKeyboard(this.actionButtons(task)),
        });
      }
    } catch (err) {
      this.logger.warn(`onSite myTasks: ${String(err)}`);
      await this.api.sendMessage(chatId, esc(this.errorMessage(err)));
    }
  }

  async claim(chatId: string, staff: User, orderId: string): Promise<void> {
    await this.runAction(chatId, staff, orderId, 'claim', (auth, id) =>
      this.onSiteService.claimOnSite(id, auth),
    );
  }

  async confirmEnRoute(
    chatId: string,
    staff: User,
    orderId: string,
  ): Promise<void> {
    await this.runAction(chatId, staff, orderId, 'en_route', (auth, id) =>
      this.onSiteService.confirmOnSiteEnRoute(id, auth),
    );
  }

  async releaseClaim(
    chatId: string,
    staff: User,
    orderId: string,
  ): Promise<void> {
    await this.runAction(chatId, staff, orderId, 'release', (auth, id) =>
      this.onSiteService.releaseOnSiteClaim(id, auth),
    );
  }

  async undoEnRoute(
    chatId: string,
    staff: User,
    orderId: string,
  ): Promise<void> {
    await this.runAction(chatId, staff, orderId, 'undo_en_route', (auth, id) =>
      this.onSiteService.undoOnSiteEnRoute(id, auth),
    );
  }

  async arrive(chatId: string, staff: User, orderId: string): Promise<void> {
    await this.runAction(chatId, staff, orderId, 'arrive', (auth, id) =>
      this.onSiteService.startOnSiteWork(id, {}, auth),
    );
  }

  async complete(chatId: string, staff: User, orderId: string): Promise<void> {
    await this.runAction(chatId, staff, orderId, 'complete', (auth, id) =>
      this.onSiteService.completeOnSite(id, auth),
    );
  }

  private async runAction(
    chatId: string,
    staff: User,
    orderId: string,
    kind: 'claim' | 'en_route' | 'arrive' | 'complete' | 'release' | 'undo_en_route',
    fn: (auth: AuthUser, id: string) => Promise<{ orderNumber?: number; status?: string; fulfillmentMode?: string }>,
  ): Promise<void> {
    if (!this.isOnSiteWasher(staff)) {
      await this.api.sendMessage(chatId, COPY.featureDenied());
      return;
    }
    try {
      const order = await this.withTenant(staff, () =>
        fn(this.asAuthUser(staff), orderId),
      );
      const num = order.orderNumber ?? '';
      const status = order.status ? statusLabel(String(order.status)) : '';
      const heading =
        kind === 'claim'
          ? `Buyurtma #${num} olindi`
          : kind === 'en_route'
            ? `Buyurtma #${num} — yo‘ldasiz`
            : kind === 'arrive'
              ? `Buyurtma #${num} — yetib keldingiz`
              : kind === 'release'
              ? `Buyurtma #${num} — egallash bekor`
              : kind === 'undo_en_route'
                ? `Buyurtma #${num} — «yo‘lda» bekor`
                : `Buyurtma #${num} tugatildi`;
      await this.api.sendMessage(
        chatId,
        [
          title('✅', heading),
          '',
          status ? line('Holat', status) : '',
          '',
          muted(
            kind === 'en_route'
              ? 'Yetib keldingizmi — «Yetib keldik» yoki web /tasks'
              : kind === 'arrive'
                ? 'Gilamlarni joyida qo‘shing — web /tasks'
                : kind === 'complete'
                ? 'To‘lov yoki batafsil — web /tasks'
                : kind === 'release'
                  ? 'Buyurtma yana ochiq navbatda'
                  : kind === 'undo_en_route'
                    ? 'Yana «Yo‘ldaman» bosishingiz mumkin'
                    : 'Keyingi qadam: «Yo‘ldaman» yoki web /tasks',
          ),
        ]
          .filter(Boolean)
          .join('\n'),
        {
          replyMarkup: this.api.inlineKeyboard([
            ...(kind === 'claim'
              ? [
                  [
                    {
                      text: "🚗 Yo'ldaman",
                      callback_data: `os_route:${orderId}`,
                    },
                  ],
                ]
              : []),
            ...(kind === 'en_route'
              ? [
                  [
                    {
                      text: '📍 Yetib keldik',
                      callback_data: `os_arrive:${orderId}`,
                    },
                  ],
                ]
              : []),
            [{ text: '🌐 /tasks', url: this.webTasksUrl() }],
          ]),
        },
      );
    } catch (err) {
      this.logger.warn(`onSite ${kind}: ${String(err)}`);
      await this.api.sendMessage(
        chatId,
        [
          title('⚠️', 'Amal bajarilmadi'),
          '',
          esc(this.errorMessage(err)),
          '',
          muted(
            kind === 'complete'
              ? 'Avval webda ishni boshlang (buyumlar). Keyin tugatishingiz mumkin.'
              : 'Qayta urinib ko‘ring yoki web /tasks dan bajaring.',
          ),
        ].join('\n'),
        {
          replyMarkup: this.api.inlineKeyboard([
            [{ text: '🌐 /tasks', url: this.webTasksUrl() }],
          ]),
        },
      );
    }
  }
}

function cLat(task: OnSiteTaskRow): number | null {
  const v = Number(task.customer?.locationLat);
  return Number.isFinite(v) ? v : null;
}

function cLng(task: OnSiteTaskRow): number | null {
  const v = Number(task.customer?.locationLng);
  return Number.isFinite(v) ? v : null;
}
