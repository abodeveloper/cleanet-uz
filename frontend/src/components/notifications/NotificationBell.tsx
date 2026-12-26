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
import { AlarmClock, Bell, BellOff, CheckCheck, Loader2, Volume2, VolumeX } from "lucide-react";
import { appToast } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useFormatDate } from "@/i18n/useFormatDate";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { leadSignalOf } from "@/modules/notifications/lead-signal-rules";
import type { NotificationTab } from "@/modules/notifications/types/notification.types";
import { useRenderNotification } from "@/modules/notifications";
import {
  ASSISTANT_ASK_PROMPT_KEY,
  notificationAssistantAsk,
} from "@/modules/notifications/notification-href";
import { canAccessOrderRequests } from "@/lib/role-access";
import { leadSoundOn, playLeadSound, setLeadSound } from "@/modules/notifications/lead-signal";
import { useAssistantUiStore } from "@/stores/assistant-ui-store";
import { useAuthStore } from "@/stores/auth-store";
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
  // Takrorlanadigan eslatmada «Kuzatuvni to'xtatish» tushunarsiz bo'lardi.
  const repeat = kind === "reminder";
  const done = repeat
    ? "assistant.alerts.repeatStopped"
    : "assistant.alerts.stopped";
  if (state === "done") {
    return (
      <span className="text-xs font-medium text-muted-foreground">
        {t(done)}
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
          toast.success(t(done));
        } catch {
          toast.message(t("assistant.alerts.gone"));
        }
        setState("done");
        void qc.invalidateQueries({ queryKey: ASSISTANT_ALERTS_KEY });
      }}
    >
      <BellOff className="size-3.5" />
      {t(repeat ? "assistant.alerts.stopRepeat" : "assistant.alerts.stop")}
    </Button>
  );
}

/** «1 soatdan keyin yana eslat» — kelgan eslatmani yozib o'tirmasdan surish. */
const SNOOZE_MINUTES = 60;
function SnoozeButton({ id }: { id: string }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const qc = useQueryClient();
  const [until, setUntil] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (until) {
    return (
      <span className="text-xs font-medium text-muted-foreground">
        {t("assistant.alerts.snoozed", { when: formatDateTime(until) })}
      </span>
    );
  }
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7 px-2.5 text-xs"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          setUntil((await alertsApi.snooze(id, SNOOZE_MINUTES)).dueAt);
          void qc.invalidateQueries({ queryKey: ASSISTANT_ALERTS_KEY });
        } catch (err) {
          appToast.fromError(err);
        }
        setBusy(false);
      }}
    >
      <AlarmClock className="size-3.5" />
      {t("assistant.alerts.snooze")}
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
  const { t } = useTranslation();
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
  const reminderId = notification.data?.reminderId;
  const snoozable =
    notification.type === "assistant_reminder" &&
    typeof reminderId === "string";
  // Muddat o'tgan mijoz: javob shu yerdan bir bosishda.
  const reply =
    notification.type === "order_request_late" && !notification.isRead
      ? leadSignalOf(notification.type, false, notification.data)
      : null;
  const hasButtons = stoppable || snoozable || !!reply;
  const times = Number(notification.data?.times) || 1;

  const row = (
    <button
      type="button"
      onClick={() => onClick(notification)}
      className={cn(
        "group flex w-full items-start gap-3 px-4 py-3 text-left transition-colors focus-visible:bg-muted/60 focus-visible:outline-none",
        // Tugmali qatorda hover butun blokda (pastdagi tugma bilan birga).
        // O'qilmagani fon bilan emas, QALIN sarlavha va nuqta bilan ajraladi.
        !hasButtons && "hover:bg-muted/60",
      )}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg",
          toneClass,
        )}
      >
        <Icon className="size-4" />
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "flex items-start gap-1 text-sm leading-snug",
            notification.isRead
              ? "text-muted-foreground"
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
        <span className="mt-1 block text-xs text-muted-foreground">
          {times > 1
            ? t("notifications.refreshed", {
                time: relativeTime(notification.createdAt),
                count: times,
              })
            : relativeTime(notification.createdAt)}
        </span>
      </span>

      {!notification.isRead && (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
      )}
    </button>
  );
  if (!hasButtons) return row;
  return (
    <div
      className="transition-colors hover:bg-muted/60"
    >
      {row}
      {/* Tugma qator TUGMASI ichida bo'la olmaydi — alohida, matn chizig'ida. */}
      <div className="-mt-1 flex flex-wrap items-center gap-2 pb-2.5 pl-15 pr-4">
        {reply && (
          <Button size="sm" className="max-lg:h-11" onClick={() => onClick(notification)}>
            {t(`operatorHome.todo.${reply.action}`)}
          </Button>
        )}
        {snoozable && <SnoozeButton id={reminderId} />}
        {stoppable && (
          <AlertStopButton kind={alertKind as AlertKind} id={alertId} />
        )}
      </div>
    </div>
  );
}

/** Yangi mijoz ovozi — shu qurilmada yoqish/o'chirish. Murojaat bilan ishlaydiganlarga. */
function LeadSoundButton() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const [on, setOn] = useState(leadSoundOn);
  if (!canAccessOrderRequests(role)) return null;
  const label = t(on ? "notifications.leadSound.on" : "notifications.leadSound.off");
  const Icon = on ? Volume2 : VolumeX;
  return (
    <Button
      variant="ghost"
      size="icon"
      className="ml-auto size-8 shrink-0 text-muted-foreground"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={() => {
        setLeadSound(!on);
        setOn(!on);
        // Yoqilganda darrov eshitiladi: qanday ovoz ekani bilinsin.
        if (!on) playLeadSound();
        appToast.success(t(on ? "notifications.leadSound.off" : "notifications.leadSound.on"));
      }}
    >
      <Icon className="size-4" />
    </Button>
  );
}

/** Operatorda «Menga tegishli» / «Umumiy» (egasi, 2026-12-27), boshqalarda avvalgidek. */
type BellView = "all" | "unread" | NotificationTab;
const COMMON_VIEWS = ["all", "unread"] as const;
const OPERATOR_VIEWS = ["mine", "shared"] as const;
const TAB_LABEL: Record<BellView, string> = {
  all: "notifications.tabAll",
  unread: "notifications.tabUnread",
  mine: "notifications.tabMine",
  shared: "notifications.tabShared",
};
const EMPTY_LABEL: Record<BellView, string> = {
  all: "notifications.empty",
  unread: "notifications.emptyUnread",
  mine: "notifications.emptyMine",
  shared: "notifications.emptyShared",
};

function NotificationPanel({
  unreadCount,
  items,
  isLoading,
  listQuery,
  markAllRead,
  onItemClick,
  view,
  views,
  onViewChange,
}: {
  view: BellView;
  views: readonly BellView[];
  onViewChange: (value: BellView) => void;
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
      <div className="shrink-0 border-b border-divider px-4 pb-3 pt-3">
        <div className="flex h-8 items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold">
            {t("notifications.title")}
          </p>
          <LeadSoundButton />
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="-mr-2 h-8 shrink-0 gap-1.5 px-2 text-xs"
              onClick={() => markAllRead.mutate()}
              disabled={markAllRead.isPending}
            >
              <CheckCheck className="size-3.5" />
              {t("notifications.markAllRead")}
            </Button>
          )}
        </div>
        <Tabs
          value={view}
          onValueChange={(v) => onViewChange(v as BellView)}
          className="mt-2"
        >
          <TabsList className="h-8 overflow-hidden rounded-lg bg-muted p-0.5">
            {views.map((tab) => (
              <TabsTrigger
                key={tab}
                value={tab}
                className="h-7 min-h-0 flex-1 gap-1.5 rounded-md px-2 py-0 text-xs data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-white/15"
              >
                {t(TAB_LABEL[tab])}
                {tab === "mine" && unreadCount > 0 && (
                  <span className="min-w-[18px] rounded-full bg-destructive px-1 text-[10px] font-bold leading-[18px] text-white tabular-nums">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
                {tab === "unread" && unreadCount > 0 && (
                  <span className="tabular-nums text-muted-foreground">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <div className="max-h-[min(32rem,62vh)] overflow-y-auto overscroll-contain">
        {isLoading ? (
          // Ro'yxat shaklidagi skelet — umumiy aylanma belgi emas.
          <div className="divide-y divide-divider" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3 px-4 py-3">
                <Skeleton className="size-8 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2 pt-0.5">
                  <Skeleton className="h-3.5 w-3/5" />
                  <Skeleton className="h-3 w-4/5" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
            <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <BellOff className="size-5" />
            </span>
            <p className="text-sm text-muted-foreground">
              {t(EMPTY_LABEL[view])}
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
      <Bell className="max-lg:size-[22px]! lg:size-[18px]" />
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
  const operator = useAuthStore((s) => s.user?.role) === "operator";
  const views = operator ? OPERATOR_VIEWS : COMMON_VIEWS;
  const [picked, setPicked] = useState<BellView | null>(null);
  const view = picked && (views as readonly BellView[]).includes(picked) ? picked : views[0];
  const isMobile = useMediaQuery("(max-width: 1023px)");

  const { data: unreadCount = 0 } = useUnreadCount();
  const listQuery = useNotificationsList(open, view);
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
      view={view}
      views={views}
      onViewChange={setPicked}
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
        className="flex w-[400px] flex-col overflow-hidden p-0 shadow-lg ring-1 ring-border"
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}
