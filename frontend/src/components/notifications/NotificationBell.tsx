import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  CheckCheck,
  Package,
  PackagePlus,
  PackageCheck,
  PackageOpen,
  Truck,
  Wallet,
  Warehouse,
  Loader2,
  ClipboardList,
  Zap,
  AlarmClock,
  Droplets,
  RotateCcw,
  Undo2,
  UserPlus,
  UserCheck,
  CalendarClock,
  CircleCheck,
  HandCoins,
  Coins,
  Percent,
  BadgeCheck,
  PhoneCall,
  Sparkles,
  MessageSquareWarning,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  useNotificationsList,
  useUnreadCount,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '@/modules/notifications';
import type {
  AppNotification,
  NotificationCategory,
} from '@/modules/notifications';
import { useRenderNotification } from '@/modules/notifications';

// Har bir kategoriya uchun ikonka va rang.
const CATEGORY_STYLE: Record<
  NotificationCategory,
  { icon: LucideIcon; className: string }
> = {
  order: { icon: Package, className: 'bg-blue-500/10 text-blue-600 dark:text-blue-400' },
  task: { icon: Truck, className: 'bg-primary/10 text-primary' },
  payment: {
    icon: Wallet,
    className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  warehouse: {
    icon: Warehouse,
    className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  },
  system: { icon: Bell, className: 'bg-muted text-muted-foreground' },
};

// Har bir bildirishnoma turi uchun mos ikonka. Rang kategoriyadan olinadi,
// ikonka esa aniq turdan — shunda hammasi bir xil bo'lib qolmaydi.
const TYPE_ICON: Record<string, LucideIcon> = {
  // Yangi buyurtma
  order_created: ClipboardList,
  order_claimed: PackageCheck,
  express_waiting: Zap,
  // Olib kelish
  pickup_driver_assigned: Truck,
  pickup_reminder: AlarmClock,
  // Yuvish navbati
  pickup_items_recorded: Droplets,
  order_items_added: PackagePlus,
  item_rewash: RotateCcw,
  washer_join_requested: UserPlus,
  washer_joined: UserCheck,
  // Qadoqlash
  item_washed: Package,
  packager_join_requested: UserPlus,
  packager_joined: UserCheck,
  // Buyurtma tayyor
  order_packaged: PackageCheck,
  // Yetkazish
  delivery_driver_assigned: Truck,
  delivery_rescheduled: CalendarClock,
  delivery_reminder: AlarmClock,
  delivery_completed: CircleCheck,
  returned_from_delivery: Undo2,
  // To'lovlar
  payment_received: Wallet,
  payment_collected_by_driver: HandCoins,
  payment_handover_confirmed: BadgeCheck,
  debt_repaid: Coins,
  amount_waived: Percent,
  order_closed: CircleCheck,
  // Ombor
  storage_requested: PackageOpen,
  storage_confirmed: Warehouse,
  storage_retrieval_prior: CalendarClock,
  storage_retrieval_today: CalendarClock,
  // Qayta qo'ng'iroq
  followup_reminder: PhoneCall,
  // Sifat nazorati
  quality_call_reminder: Sparkles,
  quality_complaint: MessageSquareWarning,
  // Qarz muddati
  debt_reminder: CalendarClock,
};

function useRelativeTime() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (iso: string) => {
    const diffMs = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diffMs / 60_000);
    if (minutes < 1) return t('notifications.justNow');
    if (minutes < 60) return t('notifications.minutesAgo', { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t('notifications.hoursAgo', { count: hours });
    const days = Math.floor(hours / 24);
    if (days < 7) return t('notifications.daysAgo', { count: days });
    return formatDateTime(iso);
  };
}

function NotificationRow({
  notification,
  onClick,
}: {
  notification: AppNotification;
  onClick: (n: AppNotification) => void;
}) {
  const relativeTime = useRelativeTime();
  const render = useRenderNotification();
  const { title, body } = render(notification);
  const style = CATEGORY_STYLE[notification.category] ?? CATEGORY_STYLE.system;
  // Ikonka aniq turdan (mos bo'lsa), rang esa kategoriyadan.
  const Icon = TYPE_ICON[notification.type] ?? style.icon;

  return (
    <button
      type="button"
      onClick={() => onClick(notification)}
      className={cn(
        'group flex w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-accent',
        !notification.isRead && 'bg-primary/[0.04]',
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full',
          style.className,
        )}
      >
        <Icon className="size-[18px]" />
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-sm leading-snug',
            notification.isRead ? 'text-foreground/80' : 'font-semibold text-foreground',
          )}
        >
          {title}
        </span>
        {body && (
          <span
            className="mt-0.5 block text-xs leading-snug text-muted-foreground line-clamp-2"
            title={body}
          >
            {body}
          </span>
        )}
        <span className="mt-1 block text-[11px] font-medium text-muted-foreground/70">
          {relativeTime(notification.createdAt)}
        </span>
      </span>

      {!notification.isRead && (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
      )}
    </button>
  );
}

export function NotificationBell({ className }: { className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const { data: unreadCount = 0 } = useUnreadCount();
  const listQuery = useNotificationsList(open);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items = listQuery.data?.pages.flatMap((p) => p.items) ?? [];
  const isLoading = listQuery.isLoading;

  const handleClick = (n: AppNotification) => {
    if (!n.isRead) markRead.mutate(n.id);
    const url = typeof n.data?.url === 'string' ? n.data.url : null;
    if (url) {
      setOpen(false);
      navigate(url);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn('relative text-muted-foreground hover:text-foreground', className)}
          aria-label={t('notifications.ariaLabel')}
        >
          <Bell className="size-[18px]" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-card">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[380px] max-w-[calc(100vw-1.5rem)] overflow-hidden p-0 shadow-lg"
      >
        {/* Sarlavha */}
        <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold">{t('notifications.title')}</p>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                {t('notifications.unreadCount', { count: unreadCount })}
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto gap-1.5 px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => markAllRead.mutate()}
              disabled={markAllRead.isPending}
            >
              <CheckCheck className="size-3.5" />
              {t('notifications.markAllRead')}
            </Button>
          )}
        </div>

        {/* Ro'yxat */}
        <div className="max-h-[min(30rem,60vh)] overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <BellOff className="size-6" />
              </span>
              <p className="text-sm text-muted-foreground">
                {t('notifications.empty')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {items.map((n) => (
                <NotificationRow key={n.id} notification={n} onClick={handleClick} />
              ))}
            </div>
          )}

          {listQuery.hasNextPage && (
            <div className="border-t p-2">
              <Button
                variant="ghost"
                size="sm"
                className="w-full gap-2 text-xs text-muted-foreground"
                onClick={() => listQuery.fetchNextPage()}
                disabled={listQuery.isFetchingNextPage}
              >
                {listQuery.isFetchingNextPage && (
                  <Loader2 className="size-3.5 animate-spin" />
                )}
                {t('notifications.loadMore')}
              </Button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
