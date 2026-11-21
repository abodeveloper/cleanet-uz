import { Fragment, useState } from "react";
import { toast } from "sonner";
import { areaKmText } from "@/modules/customers/service-area";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ClipboardList,
  ExternalLink,
  Hand,
  MessageCircleMore,
  Phone,
  PhoneCall,
  PhoneMissed,
  Search,
  Send as TelegramGlyph,
  Settings2,
  ShoppingBasket,
  CalendarClock,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InfoCallout } from "@/components/common";
import { InstagramGlyph } from "@/components/common/social-icons";
import { InstagramChatPanel } from "@/components/order-requests/InstagramChatPanel";
import { QuickRepliesDialog } from "@/components/order-requests/QuickRepliesDialog";
import { RequestDuplicates } from "@/components/order-requests/RequestDuplicates";
import { RequestReminders } from "@/components/order-requests/RequestReminders";
import { RequestTimelinePanel } from "@/components/order-requests/RequestTimelinePanel";
import {
  CallDialog,
  ClosedOutcome,
  CustomerContext,
  MatchCheck,
  OpenState,
} from "@/components/order-requests/request-parts";
import { useNow } from "@/hooks/useNow";
import { useFormatDate, useTranslation } from "@/i18n";
import { businessDayKey, formatTimeOfDay } from "@/lib/format-date";
import { formatPhoneOrDash, toTelHref } from "@/lib/phone";
import { useManagerAccess } from "@/lib/use-manager-access";
import { cn } from "@/lib/utils";
import { OrderFormSheet } from "@/components/order-requests/OrderFormSheet";
import {
  BulkAssignBar,
  RequestOwnerMenu,
} from "@/components/order-requests/AssignRequestMenu";
import { InboxTeamView } from "@/components/order-requests/InboxTeamView";
import { InboxBoardView } from "@/components/order-requests/InboxBoardView";
import { CallStartDialog } from "@/components/order-requests/CallStartDialog";
import { LeadStageSteps } from "@/components/order-requests/LeadStageSteps";
import { LeadAvatar } from "@/components/order-requests/LeadAvatar";
import { STAGE_DOT } from "@/modules/order-requests/utils/lead-steps";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common/segment-tabs";
import {
  RequestStateLine,
  RequestWhoFacts,
} from "@/components/order-requests/RequestLeadFacts";
import {
  useBotOrderingEnabled,
  useInstagramConnected,
} from "@/modules/companies/hooks/useCompanyBranding";
import {
  INBOX_CHANNELS,
  INBOX_VIEWS,
  useClaimOrderRequest,
  useInbox,
  useInstagramThread,
  useOrderRequestAssignees,
  useMarkOrderRequestCalling,
  useOrderRequest,
  type InboxChannel,
  type InboxItem,
  type InboxView,
  type OrderRequest,
} from "@/modules/order-requests";
import { useAuthStore } from "@/stores/auth-store";
import {
  requestDisplayName,
  requestSummary,
} from "@/modules/order-requests/utils/request-text";

const K = "orderRequests.inbox";
type T = (k: string, p?: Record<string, string | number>) => string;

/**
 * «Murojaatlar» — mijoz bilan ishlashning BITTA joyi (2026-11-19,
 * foydalanuvchi bilan kelishilgan; Kommo «Chat inbox» + Bitrix24 «leadsiz
 * oddiy CRM» naqshi). Ilgari bitta ish to'rt joyga bo'lingan edi
 * (Murojaatlar, Yozishmalar, AI suhbatlar, Qo'ng'iroqlar) — foydalanuvchi
 * «hamma narsa chalkashib ketgan» deb rad etgan.
 *
 * Chapda ko'rinishlar (operator savoli bo'yicha) va kanal chiplari (faqat
 * murojaati bor kanal), keyin ro'yxat — eng uzoq kutgan tepada; o'rtada
 * kanalga qarab: Instagram — yozishma va javob, boshqasi — tarix (botdagi AI
 * suhbati, qo'ng'iroq urinishlari, ichki izohlar); o'ngda murojaat. Tanlov
 * URL'da (`?view=&channel=&id=`). Telefonda — ro'yxat yoki murojaat.
 */
export function OrderRequestsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const rawView = params.get("view");
  const view: InboxView = (INBOX_VIEWS as readonly string[]).includes(
    rawView ?? "",
  )
    ? (rawView as InboxView)
    : "waiting";
  const rawChannel = params.get("channel");
  const channel: InboxChannel | "" = (
    INBOX_CHANNELS as readonly string[]
  ).includes(rawChannel ?? "")
    ? (rawChannel as InboxChannel)
    : "";
  const selectedId = params.get("id");
  const role = useAuthStore((s) => s.user?.role);
  // Rahbar va menejer: «Jamoa» ko'rinishi, mas'ul filtri, birdan berish.
  const supervisor = role === "company_admin" || role === "manager";
  const rawMode = params.get("mode");
  // «Bosqichlar» va «Jamoa» — rahbar va menejer ko'rinishlari.
  const mode: "list" | "stages" | "team" =
    supervisor && (rawMode === "team" || rawMode === "stages")
      ? rawMode
      : "list";
  const team = mode !== "list";
  const { customers: canWorkPage } = useManagerAccess();
  // «Qo'ng'iroq keldi» — tugma yoki kiruvchi qo'ng'iroq kartasi (`?call=`).
  const callParam = params.get("call");
  const [callOpen, setCallOpen] = useState(false);
  const rawOwner = params.get("owner") ?? "";
  const owner =
    supervisor && /^(none|[0-9a-f-]{36})$/i.test(rawOwner) ? rawOwner : "";
  const { data: people } = useOrderRequestAssignees(supervisor);
  const [q, setQ] = useState("");
  const { data, isLoading } = useInbox(view, channel, q.trim(), owner);
  const items = data?.items ?? [];
  const counts = data?.counts;
  const [quickOpen, setQuickOpen] = useState(false);
  // Belgilash rejimi — bir nechtasini birdan boshqa xodimga berish.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const togglePick = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const instagram = useInstagramConnected();
  // Tez javoblar — yozishma bor kanalda: Instagram yoki Telegram bot
  // (ilgari faqat Instagram'da; Telegram'dan ham javob yoziladi).
  const botReplies = useBotOrderingEnabled();
  const canEditQuick =
    (instagram || botReplies) &&
    (role === "company_admin" || role === "manager");
  // «AI gaplashyapti» — AI ishlayotgan korxonada (sonsiz ko'rinish chizilmaydi).
  const views = INBOX_VIEWS.filter(
    (v) => v !== "ai" || (counts?.views.ai ?? 0) > 0 || view === "ai",
  );
  // Kanal chiplari — faqat murojaati bor kanallar; bitta kanal bo'lsa — yo'q.
  const channels = INBOX_CHANNELS.filter(
    (ch) => (counts?.channels[ch] ?? 0) > 0 || ch === channel,
  );

  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true });
  };

  return (
    <div
      // Sarlavha (h-14 / sm:h-16) + main bo'shlig'i (2rem) + telefonda pastki
      // menyu (~4.1rem, `AssistantPage` bilan bir o'lchov) va AI tugmasi (3.5rem).
      className="flex h-[calc(100dvh-9rem-4.1rem-env(safe-area-inset-bottom))] min-h-[28rem] flex-col gap-3 sm:h-[calc(100dvh-9.5rem-4.1rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-6rem)]"
    >
      {/* Navbatlar TEPADA, sonlari bilan doim ko'rinadi (2026-11-20): ilgari
          ochiladigan ro'yxatda edi va «Menda (2)», «Vaqti keldi (1)» ochmaguncha
          ko'rinmasdi — menyuda «2», sahifada bitta qator. */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-1 flex items-center gap-2 text-xl font-semibold tracking-tight">
          <ShoppingBasket className="size-5 text-primary" />
          {t("orderRequests.title")}
        </h1>
        {team ? (
          <div className="flex-1" />
        ) : (
          <div
            className={cn(
              segmentTabsShell,
              "order-last w-full min-w-0 p-1",
            )}
          >
            <Tabs
              value={view}
              onValueChange={(v) => set({ view: v, id: null })}
            >
              <TabsList
                aria-label={t(`${K}.viewsLabel`)}
                className={segmentTabsList}
              >
                {views.map((v) => (
                  <TabsTrigger
                    key={v}
                    value={v}
                    className={cn(segmentTabsTrigger, "h-8 sm:px-3")}
                  >
                    {t(`${K}.view.${v}`)}
                    {v !== "closed" && counts ? (
                      <span className={segmentTabsCountBadge}>
                        {counts.views[v]}
                      </span>
                    ) : null}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        )}
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          {supervisor && !team ? (
            <Select
              value={owner || "all"}
              onValueChange={(v) =>
                set({ owner: v === "all" ? null : v, id: null })
              }
            >
              <SelectTrigger
                aria-label={t(`${K}.owner.label`)}
                className="h-9 w-auto max-w-[14rem] gap-2"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">
                  {t(`${K}.owner.label`)}: {t(`${K}.channel.all`).toLowerCase()}
                </SelectItem>
                <SelectItem value="none">{t(`${K}.unassigned`)}</SelectItem>
                {(people ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {!team && (channels.length > 1 || channel) ? (
            <Select
              value={channel || "all"}
              onValueChange={(v) =>
                set({ channel: v === "all" ? null : v, id: null })
              }
            >
              <SelectTrigger
                aria-label={t(`${K}.channelLabel`)}
                className="h-9 w-auto gap-2"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">
                  {t(`${K}.channelLabel`)}:{" "}
                  {t(`${K}.channel.all`).toLowerCase()}
                </SelectItem>
                {channels.map((ch) => {
                  const Icon = CHANNEL_ICON[ch];
                  return (
                    <SelectItem key={ch} value={ch}>
                      <span className="flex items-center gap-2">
                        <Icon className="size-3.5 text-muted-foreground" />
                        {t(`${K}.channel.${ch}`)}
                        {counts?.channels[ch] ? (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {counts.channels[ch]}
                          </span>
                        ) : null}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          ) : null}
          {supervisor ? (
            <div
              role="tablist"
              aria-label={t(`${K}.team.modeLabel`)}
              className="flex h-9 items-center rounded-md border border-input p-0.5"
            >
              {(["list", "stages", "team"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={m === mode}
                  onClick={() =>
                    set({ mode: m === "list" ? null : m, id: null })
                  }
                  className={cn(
                    "h-full rounded px-2.5 text-sm transition-colors",
                    m === mode
                      ? "bg-muted font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(`${K}.team.mode.${m}`)}
                </button>
              ))}
            </div>
          ) : null}
          {canWorkPage ? (
            <Button
              size="sm"
              className="h-9"
              onClick={() => setCallOpen(true)}
            >
              <PhoneCall className="size-4" />
              <span className="hidden sm:inline">
                {t(`${K}.callStart.button`)}
              </span>
            </Button>
          ) : null}
          {canEditQuick ? (
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setQuickOpen(true)}
            >
              <Settings2 className="size-4" />
              <span className="hidden sm:inline">{t(`${K}.quickReplies`)}</span>
            </Button>
          ) : null}
        </div>
      </div>

      <Card className="flex min-h-0 flex-1 overflow-hidden p-0">
        {mode === "stages" ? (
          <InboxBoardView
            onOpen={(id, closed) =>
              set({ mode: null, view: closed ? "closed" : "open", owner: null, channel: null, id })
            }
          />
        ) : team ? (
          <InboxTeamView
            onOpen={(o) =>
              set({
                mode: null,
                view: "open",
                owner: o,
                channel: null,
                id: null,
              })
            }
          />
        ) : (
          <>
            {/* 2. Ro'yxat */}
            <section
              className={cn(
                "flex w-full shrink-0 flex-col border-r border-border/60 md:w-80",
                selectedId && "hidden md:flex",
              )}
            >
              <div className="space-y-2 border-b border-border/60 p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t(`${K}.search`)}
                    className="pl-8"
                  />
                </div>
                {picked ? (
                  <BulkAssignBar
                    ids={[...picked]}
                    onDone={() => setPicked(null)}
                    onCancel={() => setPicked(null)}
                  />
                ) : (
                  <div className="flex items-start gap-2">
                    <p className="flex-1 text-xs text-muted-foreground">
                      {t(`${K}.hint.${view}`)}
                      {data &&
                      data.slaMinutes > 0 &&
                      (view === "waiting" || view === "mine")
                        ? ` ${t(`${K}.sla`, { minutes: data.slaMinutes })}`
                        : ""}
                    </p>
                    {supervisor && view !== "closed" && items.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setPicked(new Set())}
                        className="shrink-0 text-xs font-medium text-primary hover:underline"
                      >
                        {t(`${K}.bulk.start`)}
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
              <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
                {isLoading ? (
                  <li className="p-4 text-sm text-muted-foreground">…</li>
                ) : items.length === 0 ? (
                  <li className="p-6 text-center text-sm text-muted-foreground">
                    {t(`${K}.empty.${view}`)}
                  </li>
                ) : (
                  items.map((c) => (
                    <RequestRow
                      key={c.id}
                      item={c}
                      slaMinutes={data?.slaMinutes ?? 0}
                      active={c.id === selectedId}
                      checked={picked ? picked.has(c.id) : undefined}
                      onPick={() =>
                        picked ? togglePick(c.id) : set({ id: c.id })
                      }
                    />
                  ))
                )}
              </ul>
            </section>

            {/* 3–4. Suhbat yoki tarix, murojaat */}
            {selectedId ? (
              <RequestWorkspace
                id={selectedId}
                waitingSince={
                  items.find((i) => i.id === selectedId)?.inbox.waitingSince ??
                  null
                }
                slaMinutes={data?.slaMinutes ?? 0}
                onBack={() => set({ id: null })}
                onOpen={(other) => set({ id: other })}
                onSaved={() =>
                  // Buyurtma ochildi — murojaat yopildi, ro'yxatdagi keyingisi.
                  set({
                    id: items.find((i) => i.id !== selectedId)?.id ?? null,
                  })
                }
              />
            ) : (
              <div className="hidden flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground md:flex">
                <div className="space-y-2">
                  <MessageCircleMore className="mx-auto size-8 opacity-50" />
                  <p>{t(`${K}.pick`)}</p>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {quickOpen ? (
        <QuickRepliesDialog onClose={() => setQuickOpen(false)} />
      ) : null}
      {callOpen || (callParam && canWorkPage) ? (
        <CallStartDialog
          initialPhone={callParam ?? ""}
          auto={!!callParam && params.get("auto") === "1"}
          onClose={() => {
            setCallOpen(false);
            set({ call: null, auto: null });
          }}
          onOpened={(id) => {
            setCallOpen(false);
            // «Hammasi ochiq» — murojaat boshqa operatorniki bo'lsa ham shu
            // ro'yxatda turadi («Menda» da bo'lmasligi mumkin).
            set({
              call: null,
              auto: null,
              mode: null,
              view: "open",
              channel: null,
              owner: null,
              id,
            });
          }}
        />
      ) : null}
    </div>
  );
}

const CHANNEL_ICON: Record<
  InboxChannel,
  React.ComponentType<{ className?: string }>
> = {
  telegram: TelegramGlyph,
  instagram: InstagramGlyph,
  phone: Phone,
};

/** Manba belgisi — ro'yxat va sarlavha. */
function SourceIcon({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  if (source === "instagram") return <InstagramGlyph className={className} />;
  if (source === "telegram" || source === "bot_chat")
    return <TelegramGlyph className={className} />;
  if (source === "missed_call") return <PhoneMissed className={className} />;
  if (source === "outreach") return <CalendarClock className={className} />;
  return <PhoneCall className={className} />;
}

function waitShort(since: string, now: number, t: T) {
  const minutes = Math.max(
    0,
    Math.round((now - new Date(since).getTime()) / 60_000),
  );
  if (minutes < 60) return t(`${K}.wait.minutes`, { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t(`${K}.wait.hours`, { count: hours });
  return t(`${K}.wait.days`, { count: Math.floor(hours / 24) });
}

function RequestRow({
  item,
  slaMinutes,
  active,
  checked,
  onPick,
}: {
  item: InboxItem;
  slaMinutes: number;
  active: boolean;
  /** Belgilash rejimida — tanlanganmi (`undefined` — rejim o'chiq). */
  checked?: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const userId = useAuthStore((s) => s.user?.id);
  const now = useNow();
  const { inbox } = item;
  const last = inbox.lastMessage;
  const name = requestDisplayName(item, t);
  const waitedMin = inbox.waitingSince
    ? (now - new Date(inbox.waitingSince).getTime()) / 60_000
    : 0;
  // Muddat sozlangan: oshgan — qizil, yarmidan o'tgan — sariq; sozlanmagan — neytral.
  const waitTone =
    slaMinutes > 0 && waitedMin >= slaMinutes
      ? "text-destructive font-semibold"
      : slaMinutes > 0 && waitedMin >= slaMinutes / 2
        ? "text-amber-700 dark:text-amber-400 font-semibold"
        : "";
  const at = last?.at ?? item.lastMissedCallAt ?? item.createdAt;
  const today = new Date(at).toDateString() === new Date(now).toDateString();
  const preview = last
    ? `${last.direction === "out" ? `${last.byAi ? t(`${K}.prefixAi`) : t(`${K}.prefixYou`)}: ` : ""}${
        last.text ||
        (last.hasAttachment ? t("orderRequests.instagram.attachment") : "")
      }`
    : requestSummary(item, t);
  const open = item.status === "pending";
  const due = item.callbackAt && open ? new Date(item.callbackAt) : null;
  // Holat so'zi — bitta: operator kerak (AI o'tkazgan) ustun, keyin AI.
  const status = !open
    ? null
    : item.instagram?.aiHandoffAt
      ? { text: t("orderRequests.instagram.handoffChip"), strong: true }
      : inbox.aiActive
        ? { text: t(`${K}.row.ai`), strong: false }
        : null;

  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        className={cn(
          "flex w-full gap-2.5 px-3 py-2.5 text-left",
          active ? "bg-primary/10" : "hover:bg-muted/60",
        )}
      >
        {checked !== undefined ? (
          <Checkbox
            checked={checked}
            className="mt-3 shrink-0"
            tabIndex={-1}
            aria-hidden
          />
        ) : null}
        <LeadAvatar
          name={name}
          src={item.instagram?.profilePic ?? null}
          source={item.source}
        />
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex items-baseline gap-2">
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-sm",
                inbox.waitingSince ? "font-semibold" : "font-medium",
              )}
            >
              {name}
            </span>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {today ? formatTimeOfDay(at, locale) : formatDate(at)}
            </span>
          </span>
          <span
            className={cn(
              "block truncate text-xs",
              inbox.waitingSince ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {preview}
          </span>
          {/* Uchinchi qator — chip EMAS, bitta kulrang qator: kutish (rang faqat
              muddat o'tsa), holat so'zi va mas'ul. Ilgari to'rtta rangli chip
              («Operator kerak» va «AI» yonma-yon) bir-biriga zid ko'rinardi. */}
          <span className="flex min-w-0 items-center gap-1.5 pt-0.5 text-[11px] text-muted-foreground">
            {/* Bosqich so'zi — boshqa holat so'zi bo'lmasa (qatorda bitta holat). */}
            {open && item.stage && item.stage !== "ai" && !due && !status ? (
              <span className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground/80">
                <span
                  aria-hidden
                  className={cn("size-1.5 rounded-full", STAGE_DOT[item.stage])}
                />
                {t(`orderRequests.inbox.board.col.${item.stage}`)}
              </span>
            ) : null}
            {inbox.waitingSince ? (
              <span className={cn("shrink-0 tabular-nums", waitTone)}>
                {waitShort(inbox.waitingSince, now, t)}
              </span>
            ) : null}
            {due ? (
              <span
                className={cn(
                  "shrink-0",
                  // Vaqti o'tgan — kechikish (qizil).
                  due.getTime() <= now && "font-semibold text-destructive",
                )}
              >
                {t(`${K}.dueAt`, {
                  time:
                    due.toDateString() === new Date(now).toDateString()
                      ? formatTimeOfDay(item.callbackAt!, locale)
                      : formatDate(item.callbackAt!),
                })}
              </span>
            ) : null}
            {status ? (
              <span
                className={cn(
                  "shrink-0",
                  status.strong && "font-medium text-foreground",
                )}
              >
                {status.text}
              </span>
            ) : null}
            {open ? (
              <span className="ml-auto inline-flex min-w-0 items-center gap-1">
                <UserRound className="size-3 shrink-0" />
                <span className="truncate">
                  {item.owner
                    ? item.owner.id === userId
                      ? t(`${K}.owner.meShort`)
                      : (item.owner.fullName ?? "—")
                    : t(`${K}.unassigned`)}
                </span>
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
}

/** O'rtada suhbat yoki tarix, o'ngda murojaat kartasi. */
function RequestWorkspace({
  id,
  onBack,
  onOpen,
  onSaved,
  waitingSince,
  slaMinutes,
}: {
  id: string;
  waitingSince: string | null;
  slaMinutes: number;
  onBack: () => void;
  onOpen: (id: string) => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { data: request, isLoading } = useOrderRequest(id);
  // Instagram'ga yozib bo'lmasa qo'ng'iroq tugmasi suhbatdagi holat qatorida —
  // sarlavhada takrorlanmaydi.
  const { data: igThread } = useInstagramThread(request?.instagram ? id : null);
  const { customers: canWork } = useManagerAccess();
  const markCalling = useMarkOrderRequestCalling();
  const [calling, setCalling] = useState(false);
  // «Kelishildi» → buyurtma formasi yon panelda (sahifa almashmaydi).
  const [orderHref, setOrderHref] = useState<string | null>(null);
  // Kichik ekranda murojaat paneli suhbat ustida ochiladi.
  const [leadOpen, setLeadOpen] = useState(false);
  // Bitta odam ikki kanaldan yozgan (birlashtirilgan murojaat) — o'rtada tab.
  const [channelTab, setChannelTab] = useState<{
    id: string;
    tab: "instagram" | "telegram";
  } | null>(null);
  if (isLoading || !request) {
    return <div className="flex-1 p-6 text-sm text-muted-foreground">…</div>;
  }
  const name = requestDisplayName(request, t);
  const open = request.status === "pending";
  const tel = toTelHref(request.customer.phoneNumber);
  const bothChannels = !!request.instagram && !!request.chatId;
  const shownChannel: "instagram" | "telegram" =
    bothChannels && channelTab?.id === request.id
      ? channelTab.tab
      : request.instagram && (request.source === "instagram" || !request.chatId)
        ? "instagram"
        : "telegram";

  return (
    <div className="relative flex min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col bg-muted/20">
        <header className="flex items-center gap-2.5 border-b border-border/60 bg-background px-3 py-2">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={onBack}
            aria-label={t(`${K}.back`)}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <LeadAvatar
            name={name}
            src={request.instagram?.profilePic ?? null}
            source={request.source}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
              <SourceIcon source={request.source} className="size-3" />
              {t(`orderRequests.sources.${request.source}`)}
              {request.instagram?.username
                ? ` · @${request.instagram.username}`
                : ""}
              {request.customer.phoneNumber &&
              name !== formatPhoneOrDash(request.customer.phoneNumber)
                ? ` · ${formatPhoneOrDash(request.customer.phoneNumber)}`
                : ""}
            </p>
          </div>
          {open &&
          canWork &&
          tel &&
          !(shownChannel === "instagram" && igThread && !igThread.canReply) ? (
            <Button size="sm" variant="outline" asChild>
              <a href={tel} onClick={() => markCalling.mutate(request.id)}>
                <PhoneCall className="size-4" />
                <span className="hidden sm:inline">
                  {t("orderRequests.actions.call")}
                </span>
              </a>
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            className="xl:hidden"
            onClick={() => setLeadOpen((v) => !v)}
          >
            <ClipboardList className="size-4" />
            {t(`${K}.lead`)}
          </Button>
        </header>
        {bothChannels ? (
          <div className="flex gap-1 border-b border-border/60 bg-background px-3 py-1.5">
            {(["instagram", "telegram"] as const).map((c) => (
              <Button
                key={c}
                size="sm"
                variant={shownChannel === c ? "secondary" : "ghost"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setChannelTab({ id: request.id, tab: c })}
              >
                {c === "instagram" ? (
                  <MessageCircleMore className="size-3.5" />
                ) : (
                  <TelegramGlyph className="size-3.5" />
                )}
                {t(`${K}.channel.${c}`)}
              </Button>
            ))}
          </div>
        ) : null}
        <div className="min-h-0 flex-1">
          {shownChannel === "instagram" ? (
            <InstagramChatPanel request={request} canWork={canWork} fill />
          ) : (
            <RequestTimelinePanel request={request} canWork={canWork} />
          )}
        </div>
      </div>

      {/* 4. Murojaat — keng ekranda; kichikda «Murojaat» tugmasi bilan. */}
      <aside
        className={cn(
          "w-72 shrink-0 flex-col gap-3 overflow-y-auto border-l border-border/60 bg-background p-3 pb-16 xl:static xl:flex",
          leadOpen
            ? "absolute inset-y-0 right-0 z-20 flex w-full max-w-sm shadow-xl"
            : "hidden",
        )}
      >
        <div className="flex items-center gap-2">
          <p className="flex-1 text-sm font-semibold">{t(`${K}.lead`)}</p>
          {request.customer.id ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              asChild
            >
              <Link to={`/customers/${request.customer.id}`}>
                <ExternalLink className="size-3.5" />
                {t(`${K}.openCustomer`)}
              </Link>
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            className="xl:hidden"
            onClick={() => setLeadOpen(false)}
          >
            {t(`${K}.closePanel`)}
          </Button>
        </div>
        {/* «Keyingi qadam» TEPADA (2026-11-20): operatorning birinchi savoli —
            «men nima qilaman?»; ilgari asosiy tugma ustun tagida edi. */}
        <NextStep
          request={request}
          canWork={canWork}
          onRecord={() => setCalling(true)}
          state={
            <RequestStateLine
              request={request}
              waitingSince={waitingSince}
              slaMinutes={slaMinutes}
            />
          }
        >
          <RequestOwnerMenu request={request} canWork={canWork} />
        </NextStep>
        {/* Boshqarish bir joyda: eslatma «Keyingi qadam» ostida (ilgari ustun
            tagida, mijoz kartasi havolasi esa eng pastda AI tugmasi ostida edi). */}
        {open ? (
          <RequestReminders requestId={request.id} canWork={canWork} />
        ) : null}
        {open ? (
          <RequestDuplicates
            requestId={request.id}
            canWork={canWork}
            onOpen={onOpen}
          />
        ) : null}
        {request.status === "merged" && request.mergedIntoId ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpen(request.mergedIntoId!)}
          >
            {t(`${K}.duplicates.openMain`)}
          </Button>
        ) : null}
        {open && request.customerMatchCheck ? (
          <MatchCheck request={request} canWork={canWork} />
        ) : null}
        {request.customer.unknown || request.customer.removed ? (
          <CustomerContext request={request} />
        ) : null}
        <RequestWhoFacts request={request} />
        <WantFacts request={request} />
        {request.comment ? (
          <InfoCallout tone="info" title={t("orderRequests.rows.comment")}>
            {request.comment}
          </InfoCallout>
        ) : null}
        {open ? <OpenState request={request} /> : null}
      </aside>

      {calling ? (
        <CallDialog
          request={request}
          onClose={() => setCalling(false)}
          onAgreed={(href) => setOrderHref(href)}
        />
      ) : null}
      <OrderFormSheet
        href={orderHref}
        title={request.customer.fullName}
        onClose={() => setOrderHref(null)}
        onSaved={() => {
          setOrderHref(null);
          onSaved();
        }}
      />
    </div>
  );
}

/**
 * «Nima xohlaydi» — faqat MA'LUM narsalar (2026-11-21, rahbar: «oddiy
 * qo'ng'iroqda unisi kiritilgan, bunisi yo'q deb chiqadimi?»). Maydonlar
 * botdagi formadan; qo'ng'iroq yoki yozishmada ular bo'sh bo'lib, har biri
 * «Aytilmagan» va soxta «Qo'ng'iroqda kelishiladi» chiqardi. Endi bo'sh qator
 * chizilmaydi; hech narsa bo'lmasa — kanalga qarab bitta jumla.
 */
function WantFacts({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const address = request.addressText ?? request.customer.address ?? null;
  // «Qachon» — faqat mijoz botda o'zi tanlagan bo'lsa; boshqa kanalda
  // `agree` — tizim qo'ygan standart, mijoz aytgani emas.
  const when =
    request.preferredWhen !== "agree" ||
    request.source === "telegram"
      ? request.preferredWhen
      : null;
  const rows: { label: string; value: React.ReactNode }[] = [];
  if (request.fulfillmentMode)
    rows.push({
      label: t("orderRequests.rows.mode"),
      value: t(`orderRequests.mode.${request.fulfillmentMode}`),
    });
  if (request.services.length)
    rows.push({
      label: t("orderRequests.rows.services"),
      value: request.services.map((s) => s.name).join(", "),
    });
  if (when)
    rows.push({
      label: t(`${K}.fact.when`),
      value: <WhenFact when={when} createdAt={request.createdAt} />,
    });
  if (address)
    rows.push({
      label: t("orderRequests.rows.address"),
      value: (
        <>
          {address}
          {request.outsideAreaKm != null ? (
            <span className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full bg-amber-500"
              />
              {t("orderRequests.outsideArea", {
                km: areaKmText(request.outsideAreaKm),
              })}
            </span>
          ) : null}
        </>
      ),
    });
  const byPhone = ["call", "missed_call", "outreach"].includes(request.source);
  return (
    <>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t(`${K}.want.title`)}
      </h3>
      {rows.length ? (
        <dl className="-mt-1.5 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1.5 text-sm">
          {rows.map((r) => (
            <Fragment key={r.label}>
              <dt className="text-muted-foreground">{r.label}</dt>
              <dd>{r.value}</dd>
            </Fragment>
          ))}
        </dl>
      ) : (
        <p className="-mt-1.5 text-sm text-muted-foreground">
          {byPhone ? t(`${K}.want.emptyCall`) : t(`${K}.want.emptyChat`)}
        </p>
      )}
    </>
  );
}

/**
 * «Keyingi qadam» — BITTA asosiy tugma: hech kim olmagan bo'lsa «Olish»,
 * olingan bo'lsa «Natijani yozish»; yopilganda — natija.
 */
function NextStep({
  request,
  canWork,
  onRecord,
  state,
  children,
}: {
  request: OrderRequest;
  canWork: boolean;
  onRecord: () => void;
  /** Murojaat hozir qayerda turibdi — bitta jumla. */
  state?: React.ReactNode;
  /** Mas'ul va «Boshqa xodimga berish». */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const claim = useClaimOrderRequest();
  const open = request.status === "pending";
  if (!open)
    return (
      <div className="grid gap-2.5">
        <LeadStageSteps request={request} />
        <ClosedOutcome request={request} />
      </div>
    );
  const unclaimed = !request.owner;
  return (
    <div className="grid gap-2.5 rounded-xl border border-border/70 bg-muted/30 p-3">
      <LeadStageSteps request={request} />
      {state}
      {children}
      {canWork ? (
        unclaimed ? (
          <>
            <p className="text-xs text-muted-foreground">
              {t(`${K}.nextStep.unclaimed`)}
            </p>
            <Button
              disabled={claim.isPending}
              onClick={() =>
                claim
                  .mutateAsync(request.id)
                  .catch((err) =>
                    toast.error(
                      err instanceof Error ? err.message : String(err),
                    ),
                  )
              }
            >
              <Hand className="size-4" />
              {t("orderRequests.claim")}
            </Button>
          </>
        ) : (
          <Button onClick={onRecord}>
            <ClipboardList className="size-4" />
            {t("orderRequests.actions.recordOutcome")}
          </Button>
        )
      ) : (
        <p className="text-sm text-muted-foreground">
          {t(`${K}.nextStep.viewOnly`)}
        </p>
      )}
    </div>
  );
}

/**
 * «Qachon» — aniq SANA bilan: botdagi «Bugun» so'rov kunining bugunisi, 6
 * kundan keyin ham «Bugun» deb yozilardi. O'tib ketgan bo'lsa shuni aytadi.
 */
function WhenFact({ when, createdAt }: { when: string; createdAt: string }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  if (when !== "today" && when !== "tomorrow")
    return <>{t(`orderRequests.when.${when}`)}</>;
  const day = businessDayKey(createdAt);
  const target = new Date(`${day}T12:00:00+05:00`);
  if (when === "tomorrow") target.setUTCDate(target.getUTCDate() + 1);
  const targetKey = businessDayKey(target.toISOString());
  const past = targetKey < businessDayKey(new Date().toISOString());
  return (
    <>
      {formatDate(target.toISOString())}
      {past ? (
        <span className="ml-1 text-xs text-amber-700 dark:text-amber-400">
          ({t(`${K}.nextStep.passed`)})
        </span>
      ) : null}
    </>
  );
}
