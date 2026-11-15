import { useState, type ComponentPropsWithoutRef } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  alertsApi,
  ASSISTANT_ALERTS_KEY,
} from "@/modules/ai-assistant/alerts-api";
import type { AlertKind } from "@/modules/ai-assistant";
import { useNavigate } from "react-router-dom";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { Bell, BellOff, CheckCheck, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useFormatDate } from "@/i18n/useFormatDate";
import { Button } from "@/components/ui/button";
import { MobileBottomSheet } from "@/components/common/MobileBottomSheet";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  useNotificationsList,
  useUnreadCount,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from "@/modules/notifications";
import type { AppNotification } from "@/modules/notifications";
import { useRenderNotification } from "@/modules/notifications";
import {
  ASSISTANT_ASK_PROMPT_KEY,
  notificationAssistantAsk,
} from "@/modules/notifications/notification-href";
import { useAssistantUiStore } from "@/stores/assistant-ui-store";
import {
  isUrgentNotification,
  notificationIcon,
  notificationTone,
} from "@/modules/notifications/notification-icons";
import { NOTIFICATION_TONE_CLASS } from "@/components/notifications/NotificationToast";
import { NotificationUrgentMark } from "@/components/notifications/NotificationUrgentMark";

const TONE_CLASS = NOTIFICATION_TONE_CLASS;

function useRelativeTime() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (iso: string) => {
    const diffMs = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diffMs / 60_000);
    if (minutes < 1) return t("notifications.justNow");
    if (minutes < 60) return t("notifications.minutesAgo", { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("notifications.hoursAgo", { count: hours });
    const days = Math.floor(hours / 24);
    if (days < 7) return t("notifications.daysAgo", { count: days });
    return formatDateTime(iso);
  };
}

/**
 * «Har kuni» AI kuzatuvi xabarining o'zida «To'xtatish» — kuzatuvni o'chirish
 * uchun chatga borib yozish shart emas (ChatGPT Tasks naqshi).
 */
function AlertStopButton({ kind, id }: { kind: AlertKind; id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  if (state === "done") {
    return (
      <span className="text-xs font-medium text-muted-foreground">
        {t("assistant.alerts.stopped")}
      </span>
    );
  }
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7 px-2.5 text-xs"
      disabled={state === "busy"}
      onClick={async () => {
        setState("busy");
        try {
          await alertsApi.remove(kind, id);
          toast.success(t("assistant.alerts.stopped"));
        } catch {
          toast.message(t("assistant.alerts.gone"));
        }
        setState("done");
        void qc.invalidateQueries({ queryKey: ASSISTANT_ALERTS_KEY });
      }}
    >
      <BellOff className="size-3.5" />
      {t("assistant.alerts.stop")}
    </Button>
  );
}

const ALERT_KINDS_SET = new Set<string>([
  "reminder",
  "order_watch",
  "metric_watch",
]);

function NotificationRow({
  notification,
  onClick,
}: {
  notification: AppNotification;
  onClick: (n: AppNotification) => void;
}) {
  const unreadBg = "bg-primary/[0.05] dark:bg-primary/[0.10]";
  const relativeTime = useRelativeTime();
  const render = useRenderNotification();
  const { title, lines } = render(notification);
  const msg =
    typeof notification.data?.msg === "string" ? notification.data.msg : null;
  const urgent = isUrgentNotification(notification.type, msg);
  const toneClass =
    TONE_CLASS[notificationTone(notification.type, notification.category, msg)];
  // Ikonka aniq turdan; rang — jarima/ogohlantirish/kategoriya ohangi.
  const Icon = notificationIcon(notification.type, notification.category);

  const alertKind = notification.data?.alertKind;
  const alertId = notification.data?.alertId;
  const stoppable =
    typeof alertKind === "string" &&
    ALERT_KINDS_SET.has(alertKind) &&
    typeof alertId === "string";

  const row = (
    <button
      type="button"
      onClick={() => onClick(notification)}
      className={cn(
        "group flex w-full items-start gap-3 px-3 py-3 text-left transition-colors",
        // Tugmali qatorda fon va hover butun blokda (pastdagi tugma bilan birga).
        !stoppable && "hover:bg-accent",
        !stoppable && !notification.isRead && unreadBg,
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full",
          toneClass,
        )}
      >
        <Icon className="size-[18px]" />
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "flex items-start gap-1 text-sm leading-snug",
            notification.isRead
              ? "text-foreground/80"
              : "font-semibold text-foreground",
          )}
        >
          {urgent ? <NotificationUrgentMark /> : null}
          <span className="min-w-0">{title}</span>
        </span>
        {lines.length > 0 && (
          // Har fakt o'z qatorida: «Mijoz: …», «Jami: …», «Qarz: …» bitta
          // xatboshiga tiqilganda qayerda biri tugab, ikkinchisi boshlangani
          // bilinmay qolardi.
          <span className="mt-1 block space-y-0.5">
            {lines.map((line, i) => (
              <span
                key={i}
                className="block text-xs leading-snug text-muted-foreground"
              >
                {line}
              </span>
            ))}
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
  if (!stoppable) return row;
  return (
    <div
      className={cn(
        "transition-colors hover:bg-accent",
        !notification.isRead && unreadBg,
      )}
    >
      {row}
      {/* Tugma qator TUGMASI ichida bo'la olmaydi — alohida, matn chizig'ida. */}
      <div className="-mt-1 pb-2.5 pl-[60px] pr-3">
        <AlertStopButton kind={alertKind as AlertKind} id={alertId} />
      </div>
    </div>
  );
}

function NotificationPanel({
  unreadCount,
  items,
  isLoading,
  listQuery,
  markAllRead,
  onItemClick,
}: {
  unreadCount: number;
  items: AppNotification[];
  isLoading: boolean;
  listQuery: ReturnType<typeof useNotificationsList>;
  markAllRead: ReturnType<typeof useMarkAllNotificationsRead>;
  onItemClick: (n: AppNotification) => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 bg-muted/35 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-sm font-semibold">
            {t("notifications.title")}
          </p>
          {unreadCount > 0 && (
            <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
              {t("notifications.unreadCount", { count: unreadCount })}
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-auto shrink-0 gap-1.5 px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
          >
            <CheckCheck className="size-3.5" />
            {t("notifications.markAllRead")}
          </Button>
        )}
      </div>

      <div className="max-h-[min(30rem,60vh)] overflow-y-auto overscroll-contain">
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
              {t("notifications.empty")}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-divider">
            {items.map((n) => (
              <NotificationRow
                key={n.id}
                notification={n}
                onClick={onItemClick}
              />
            ))}
          </div>
        )}

        {listQuery.hasNextPage && (
          <div className="border-t border-divider p-2">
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
              {t("notifications.loadMore")}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

function NotificationTrigger({
  unreadCount,
  className,
  ...props
}: {
  unreadCount: number;
  className?: string;
} & ComponentPropsWithoutRef<typeof Button>) {
  const { t } = useTranslation();

  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn(
        "relative text-muted-foreground hover:text-foreground",
        className,
      )}
      aria-label={t("notifications.ariaLabel")}
      {...props}
    >
      <Bell className="size-[18px]" />
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-card">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Button>
  );
}

export function NotificationBell({ className }: { className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const openChat = useAssistantUiStore((s) => s.openChat);
  const [open, setOpen] = useState(false);
  const isMobile = useMediaQuery("(max-width: 1023px)");

  const { data: unreadCount = 0 } = useUnreadCount();
  const listQuery = useNotificationsList(open);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items = listQuery.data?.pages.flatMap((p) => p.items) ?? [];
  const isLoading = listQuery.isLoading;

  const handleClick = (n: AppNotification) => {
    if (!n.isRead) markRead.mutate(n.id);
    // Ertalabki tahlil — AI yordamchi shu savol bilan ochiladi va darhol javob beradi.
    const ask = notificationAssistantAsk(n.data);
    if (ask) {
      setOpen(false);
      openChat(t(ASSISTANT_ASK_PROMPT_KEY[ask]));
      return;
    }
    const url = typeof n.data?.url === "string" ? n.data.url : null;
    if (url) {
      setOpen(false);
      navigate(url);
    }
  };

  const panel = (
    <NotificationPanel
      unreadCount={unreadCount}
      items={items}
      isLoading={isLoading}
      listQuery={listQuery}
      markAllRead={markAllRead}
      onItemClick={handleClick}
    />
  );

  if (isMobile) {
    return (
      <>
        <NotificationTrigger
          unreadCount={unreadCount}
          className={className}
          onClick={() => setOpen(true)}
        />
        <MobileBottomSheet
          open={open}
          onOpenChange={setOpen}
          title={t("notifications.title")}
        >
          {panel}
        </MobileBottomSheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <NotificationTrigger unreadCount={unreadCount} className={className} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        // Qorong'i rejimda panel rangi sarlavhaga juda yaqin — chegara bo'lmasa
        // panel orqa fonga qo'shilib ketardi.
        className="flex w-[380px] flex-col overflow-hidden p-0 shadow-lg ring-1 ring-border"
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}
