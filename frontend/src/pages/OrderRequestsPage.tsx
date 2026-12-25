import { useEffect, useState } from "react";
import { toast } from "sonner";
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
  SearchX,
  Send as TelegramGlyph,
  Settings2,
  CalendarClock,
  UserRound,
  UserRoundX,
  UsersRound,
  List,
  Columns3,
  MessageSquareText,
  MessagesSquare,
  AlarmClock,
  Sparkles,
  Inbox,
  CheckCheck,
  CircleHelp,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, HintTooltip, InfoCallout } from "@/components/common";
import {
  InboxListLoading,
  RequestWorkspaceLoading,
} from "@/components/order-requests/InboxListLoading";
import { UserAvatar } from "@/components/common/UserAvatar";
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
import { formatTimeOfDay } from "@/lib/format-date";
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
import { InboxTabsGuideDialog } from "@/components/order-requests/InboxTabsGuideDialog";
import { LeadStageSteps } from "@/components/order-requests/LeadStageSteps";
import { LeadAvatar } from "@/components/order-requests/LeadAvatar";
import {
  INBOX_VIEW_DOT,
  inboxRowState,
} from "@/modules/order-requests/utils/inbox-row-state";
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
  RequestWantFacts,
  RequestWhoFacts,
} from "@/components/order-requests/RequestLeadFacts";
import {
  useBotOrderingEnabled,
  useInstagramConnected,
} from "@/modules/companies/hooks/useCompanyBranding";
import {
  buildOrderRequestOrderHref,
  INBOX_CHANNELS,
  INBOX_SCOPES,
  INBOX_VIEWS,
  useClaimOrderRequest,
  useInbox,
  useInboxCounts,
  useInstagramThread,
  useOrderRequestAssignees,
  useMarkOrderRequestCalling,
  useOrderRequest,
  type InboxChannel,
  type InboxItem,
  type InboxScope,
  type InboxView,
  type OrderRequest,
} from "@/modules/order-requests";
import { useAuthStore } from "@/stores/auth-store";
import {
  requestDisplayName,
  requestSourceLabel,
  requestSummary,
} from "@/modules/order-requests/utils/request-text";

const K = "orderRequests.inbox";
const MODE_ICON = { list: List, stages: Columns3, team: UsersRound } as const;
const VIEW_ICON: Record<
  InboxView,
  React.ComponentType<{ className?: string }>
> = {
  waiting: MessageSquareText,
  due: AlarmClock,
  later: CalendarClock,
  ai: Sparkles,
  working: MessagesSquare,
  closed: CheckCheck,
};
const SCOPE_ICON: Record<
  InboxScope,
  React.ComponentType<{ className?: string }>
> = {
  mine: UserRound,
  unowned: UserRoundX,
  all: UsersRound,
};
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
  // Menyudan ochilganda (manzilda tanlov yo'q) server aytgan joyga BIR MARTA
  // o'tiladi va tanlov manzilga yoziladi: keyin operator murojaatni olsa ham
  // ro'yxat o'zi boshqa bo'limga sakramaydi.
  const bare = params.size === 0;
  const landing = useInboxCounts(bare);
  const start = bare ? landing.data?.start : undefined;
  useEffect(() => {
    if (start) setParams({ scope: start.scope, view: start.view }, { replace: true });
  }, [start, setParams]);
  const landingPending = bare && (landing.isPending || Boolean(start));
  const rawView = params.get("view");
  // Eski havolalar: `view=mine` → «Meniki», `view=open` → «Ishlanmoqda».
  const view: InboxView =
    rawView === "open"
      ? "working"
      : (INBOX_VIEWS as readonly string[]).includes(rawView ?? "")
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
  // Kimniki (2026-11-21): operatorga odatda «Meniki», rahbar va menejerga —
  // «Hammasi». Holatlar shu doira ichida sanaladi.
  const rawScope = params.get("scope") ?? (rawView === "mine" ? "mine" : null);
  const scope: InboxScope = (INBOX_SCOPES as readonly string[]).includes(
    rawScope ?? "",
  )
    ? (rawScope as InboxScope)
    : // Xabarnomadagi havola (`?id=`) boshqa operatorniki yoki mas'ulsiz
      // bo'lishi mumkin: «Meniki» da ro'yxat bo'sh ko'rinardi.
      supervisor || selectedId
      ? "all"
      : "mine";
  const { customers: canWorkPage } = useManagerAccess();
  // «Qo'ng'iroq keldi» — tugma yoki kiruvchi qo'ng'iroq kartasi (`?call=`).
  const callParam = params.get("call");
  const [callOpen, setCallOpen] = useState(false);
  const rawOwner = params.get("owner") ?? "";
  // «Mas'ul» filtri — faqat «Hammasi» doirasida.
  const owner =
    supervisor && scope === "all" && /^(none|[0-9a-f-]{36})$/i.test(rawOwner)
      ? rawOwner
      : "";
  const { data: people } = useOrderRequestAssignees(supervisor);
  const [q, setQ] = useState("");
  const { data, isLoading, isPlaceholderData } = useInbox(
    view,
    channel,
    q.trim(),
    owner,
    scope,
  );
  // Oldingi tab/doiraning qatorlari yangi tab ostida ko'rsatilmaydi — skelet;
  // sonlar esa (doira, holat, kanal) yangisi kelguncha joyida turadi.
  const listLoading = isLoading || isPlaceholderData || landingPending;
  const items = listLoading ? [] : (data?.items ?? []);
  const counts = data?.counts;
  const [quickOpen, setQuickOpen] = useState(false);
  const [tabsGuide, setTabsGuide] = useState(false);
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
      className={cn(
        "flex min-h-[28rem] flex-col gap-4 lg:h-[calc(100dvh-6rem)]",
        selectedId && !team
          ? "h-[calc(100dvh-6rem-var(--tabbar-height))] md:h-[calc(100dvh-9.5rem-var(--tabbar-height))]"
          : "h-[calc(100dvh-9.5rem-var(--tabbar-height))]",
      )}
    >
      {/* Ikki BARQAROR qator (2026-11-21, rahbar: «tab yoki tanlov
          almashganda tepa-past o'ynayapti»): 1) sarlavha va ko'rinish,
          amallar — hamma rejimda bir xil; 2) navbatlar va filtrlar yoki
          rejim izohi — doim bir xil balandlikda (tab qatori 50px). Tanlovlar qat'iy
          enli — tanlangan ism uzunligi qatorni surmaydi. */}
      {/* Telefonda ochilgan murojaat — butun ekran: sarlavha va tablar 24 rem
          olib, yozishmaning O'ZI ko'rinmasdi (2026-12-25). Orqaga — suhbat
          tepasidagi strelka. */}
      <div
        className={cn(
          "flex flex-col gap-6",
          selectedId && !team && "hidden md:flex",
        )}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="mr-1 flex items-center gap-2 text-xl font-semibold tracking-tight">
            <MessagesSquare className="size-5 text-primary" />
            {t("orderRequests.title")}
          </h1>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {supervisor ? (
              <div
                role="tablist"
                aria-label={t(`${K}.team.modeLabel`)}
                className="flex h-11 items-center gap-1 rounded-xl border border-border/60 bg-card p-1 shadow-sm"
              >
                {(["list", "stages", "team"] as const).map((m) => {
                  const Icon = MODE_ICON[m];
                  return (
                    <HintTooltip key={m} label={t(`${K}.team.mode.${m}`)}>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={m === mode}
                        aria-label={t(`${K}.team.mode.${m}`)}
                        onClick={() =>
                          set({ mode: m === "list" ? null : m, id: null })
                        }
                        className={cn(
                          "flex h-full items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-all",
                          m === mode
                            ? "bg-primary/10 text-primary ring-1 ring-primary/25"
                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                        )}
                      >
                        <Icon className="size-4" />
                        <span className="hidden sm:inline">
                          {t(`${K}.team.mode.${m}`)}
                        </span>
                      </button>
                    </HintTooltip>
                  );
                })}
              </div>
            ) : null}
            {canWorkPage ? (
              <Button
                className="h-11 rounded-xl px-4 shadow-sm"
                onClick={() => setCallOpen(true)}
              >
                <PhoneCall className="size-4" />
                <span className="hidden sm:inline">
                  {t(`${K}.callStart.button`)}
                </span>
              </Button>
            ) : null}
            {canEditQuick ? (
              <HintTooltip label={t(`${K}.quickReplies`)}>
                <Button
                  variant="outline"
                  className="h-11 rounded-xl px-3.5 shadow-sm"
                  aria-label={t(`${K}.quickReplies`)}
                  onClick={() => setQuickOpen(true)}
                >
                  <Settings2 className="size-4" />
                  <span className="hidden sm:inline">
                    {t(`${K}.quickReplies`)}
                  </span>
                </Button>
              </HintTooltip>
            ) : null}
          </div>
        </div>
        {/* 2-qator — KIMNIKI (chizma bo'yicha alohida qator, yonida izoh);
            «Bosqichlar» / «Jamoa» rejimida shu joyda rejim izohi. */}
        {!team ? (
          <div className="-mt-2 flex flex-wrap items-center gap-3">
            {/* KIMNIKI — holatdan alohida o'q (2026-11-21, rahbar: «menda 8 ta
              bor, lekin qaysi bosqichda bilmayman»). Pastdagi holat tablari
              shu doira ichida sanaladi. */}
            <div
              role="radiogroup"
              aria-label={t(`${K}.scope.label`)}
              className="flex h-11 items-center gap-1 rounded-xl border border-border/60 bg-card p-1 shadow-sm"
            >
              {INBOX_SCOPES.map((sc) => {
                const Icon = SCOPE_ICON[sc];
                const active = sc === scope;
                return (
                  <HintTooltip key={sc} label={t(`${K}.scope.hint.${sc}`)}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() =>
                        set({ scope: sc, owner: null, id: null, view: null })
                      }
                      className={cn(
                        "flex h-full items-center gap-2 rounded-lg px-3 text-sm font-medium transition-all",
                        active
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <Icon className="size-4" />
                      {/* Telefonda tanlangan bo'lim nomi ko'rinadi — uchta
                          belgining o'zi «qayerdaman?» ga javob bermaydi. */}
                      <span className={cn(!active && "hidden sm:inline")}>
                        {t(`${K}.scope.${sc}`)}
                      </span>
                      <span
                        className={cn(
                          "min-w-[1.75rem] rounded-full px-1.5 text-center text-xs tabular-nums",
                          active ? "bg-black/10" : "bg-muted",
                        )}
                      >
                        {counts ? counts.scopes[sc] : "\u00a0"}
                      </span>
                    </button>
                  </HintTooltip>
                );
              })}
            </div>
            <span className="text-sm text-muted-foreground">
              {t(`${K}.scope.hint.${scope}`)}
            </span>
          </div>
        ) : null}
        {team ? (
          <div className="flex min-h-[50px] items-center gap-2 rounded-xl border border-border/35 bg-card px-4 text-sm text-muted-foreground shadow-[var(--shadow-card)] dark:border-white/15 dark:bg-muted/40">
            {(() => {
              const Icon = MODE_ICON[mode];
              return <Icon className="size-4 shrink-0 text-primary" />;
            })()}
            <span className="min-w-0 py-1.5 leading-snug">{t(`${K}.team.modeHint.${mode}`)}</span>
          </div>
        ) : (
          <div className="flex gap-2">
            <div className={cn(segmentTabsShell, "min-w-0 flex-1 p-1")}>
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
                      className={cn(
                        segmentTabsTrigger,
                        "h-auto py-1.5 sm:px-3",
                      )}
                    >
                      {/* Izoh ICHKI yozuvda: tugmaga qo'yilsa tooltip o'z
                        `data-state` ini berib, tabning «faol» rangini bosardi.
                        Chizma bo'yicha: rangli nuqta, nom, son va ostida
                        qisqa izoh — tab nimani anglatishi darrov ko'rinadi. */}
                      <HintTooltip
                        label={t(`${K}.tabGuide.${v}.what`)}
                        side="bottom"
                      >
                        <span className="flex flex-col items-center gap-0.5">
                          <span className="flex items-center gap-1.5">
                            {v !== "closed" ? (
                              <span
                                aria-hidden
                                className={cn(
                                  "size-2 shrink-0 rounded-full",
                                  INBOX_VIEW_DOT[v],
                                )}
                              />
                            ) : (
                              <CheckCheck className="size-3.5 shrink-0 opacity-80" />
                            )}
                            {t(`${K}.view.${v}`)}
                            {v !== "closed" ? (
                              <span
                                className={cn(
                                  segmentTabsCountBadge,
                                  // 1 dan 99 gacha bir xil eni — son o'zgarsa
                                  // tablar qimirlamasin.
                                  "min-w-[1.75rem]",
                                )}
                              >
                                {counts ? counts.views[v] : "\u00a0"}
                              </span>
                            ) : null}
                          </span>
                          <span className="hidden text-[11px] font-normal opacity-75 lg:block">
                            {t(`${K}.tabShort.${v}`)}
                          </span>
                        </span>
                      </HintTooltip>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
            {/* «Tablar nimani anglatadi?» — hammasi bitta oynada. */}
            <HintTooltip label={t(`${K}.tabGuide.button`)}>
              <button
                type="button"
                aria-label={t(`${K}.tabGuide.button`)}
                onClick={() => setTabsGuide(true)}
                className={cn(
                  segmentTabsShell,
                  "flex w-[50px] sm:w-[50px] shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-primary",
                )}
              >
                <CircleHelp className="size-5" />
              </button>
            </HintTooltip>
          </div>
        )}
      </div>

      <Card className="flex min-h-0 flex-1 overflow-hidden p-0">
        {mode === "stages" ? (
          <InboxBoardView
            onOpen={(id, closed) =>
              set({
                mode: null,
                scope: "all",
                view: closed ? "closed" : null,
                owner: null,
                channel: null,
                id,
              })
            }
          />
        ) : team ? (
          <InboxTeamView
            onOpen={(o) =>
              set({
                mode: null,
                scope: "all",
                view: null,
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
                "flex w-full shrink-0 flex-col border-r border-border/60 md:w-[22rem]",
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
                {/* «Mas'ul» — to'liq qatorda va rahbarga DOIM ko'rinadi:
                    faqat «Hammasi» da chiqqanda doira almashganda ro'yxat
                    siljirdi (rahbar: «bosganda qimirlab ketyapti»). «Meniki» va
                    «Mas'ulsiz» da qiymat doiraning o'zi, tanlov o'chiq. */}
                {supervisor ? (
                  <Select
                    value={
                      scope === "all"
                        ? owner || "all"
                        : scope === "mine"
                          ? "__me"
                          : "none"
                    }
                    disabled={scope !== "all"}
                    onValueChange={(v) =>
                      set({ owner: v === "all" ? null : v, id: null })
                    }
                  >
                    <SelectTrigger
                      aria-label={t(`${K}.owner.label`)}
                      className="h-9 w-full min-w-0 gap-1.5 rounded-lg px-2.5 text-[13px] disabled:opacity-70 [&>span]:truncate"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end">
                      <SelectItem value="all">
                        <span className="flex items-center gap-2">
                          <UsersRound className="size-4 text-muted-foreground" />
                          {t(`${K}.owner.label`)}:{" "}
                          {t(`${K}.channel.all`).toLowerCase()}
                        </span>
                      </SelectItem>
                      {scope === "mine" ? (
                        <SelectItem value="__me">
                          <span className="flex items-center gap-2">
                            <UserRound className="size-4 text-muted-foreground" />
                            {t(`${K}.owner.label`)}: {t(`${K}.owner.meShort`)}
                          </span>
                        </SelectItem>
                      ) : null}
                      <SelectItem value="none">
                        <span className="flex items-center gap-2">
                          <UserRoundX className="size-4 text-muted-foreground" />
                          {t(`${K}.unassigned`)}
                        </span>
                      </SelectItem>
                      {(people ?? []).map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          <span className="flex items-center gap-2">
                            <UserAvatar
                              avatarUrl={p.avatarUrl}
                              fullName={p.fullName}
                              className="size-5"
                              fallbackClassName="bg-primary/10 text-[10px] font-semibold text-primary"
                            />
                            {p.fullName}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                {/* Kanal — CHIPLAR, son bilan doim ko'rinadi (rahbar: «nechtasi
                    Telegramdan, nechtasi Instagramdan — ko'rinmayapti»). Son
                    shu tab, mas'ul va qidiruv ichida — ro'yxat bilan bir xil. */}
                <div className="flex flex-wrap gap-1.5">
                  {(["", ...INBOX_CHANNELS] as const).map((ch) => {
                    const n = ch
                      ? (data?.viewChannels?.[ch] ?? 0)
                      : (data?.viewChannels?.total ?? 0);
                    // Korxonada ochiq murojaati bor kanal DOIM chiziladi (0 bo'lsa
                    // xira) — tab almashganda chiplar soni o'zgarib ro'yxat
                    // siljimasin; umuman ishlatilmagan kanal chizilmaydi.
                    if (
                      ch &&
                      !n &&
                      ch !== channel &&
                      !(counts?.channels[ch] ?? 0)
                    )
                      return null;
                    const active = ch === channel;
                    const Icon = ch ? CHANNEL_ICON[ch] : Inbox;
                    return (
                      <button
                        key={ch || "all"}
                        type="button"
                        aria-pressed={active}
                        onClick={() => set({ channel: ch || null, id: null })}
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors",
                          active
                            ? "border-primary/40 bg-primary/10 font-medium text-primary"
                            : "border-border/70 bg-background text-muted-foreground hover:border-border hover:text-foreground",
                          !active && !n && "opacity-60",
                        )}
                      >
                        <Icon className="size-3.5" />
                        {ch ? t(`${K}.channel.${ch}`) : t(`${K}.channel.all`)}
                        <span
                          className={cn(
                            "rounded-full px-1.5 text-[11px] tabular-nums",
                            active ? "bg-primary/15" : "bg-muted",
                          )}
                        >
                          {n}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {picked ? (
                  <BulkAssignBar
                    ids={[...picked]}
                    onDone={() => setPicked(null)}
                    onCancel={() => setPicked(null)}
                  />
                ) : (
                  <div className="flex items-start gap-2">
                    {/* Uch qatorga joy — ko'rinish almashganda ro'yxat siljimasin. */}
                    <p className="min-h-[3rem] flex-1 text-xs text-muted-foreground">
                      {t(`${K}.hint.${view}`)}
                      {data && data.slaMinutes > 0 && view === "waiting"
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
              {selectedId && !listLoading && !picked && !items.some((i) => i.id === selectedId) ? (
                <NotInListBar
                  id={selectedId}
                  view={view}
                  onGo={(v) => set({ view: v, scope: "all", owner: null, channel: null })}
                />
              ) : null}
              <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
                {listLoading ? (
                  // Suhbatlar ro'yxati — yuklanish ham qator shaklida.
                  <InboxListLoading />
                ) : items.length === 0 ? (
                  <li>
                    {/* Bo'sh holat — loyihaning `EmptyState` i (soha rasmi);
                        filtr yoki qidiruv bo'lsa — lupa va qanday chiqish. */}
                    <EmptyState
                      bare
                      icon={q.trim() || owner || channel ? SearchX : undefined}
                      title={t(`${K}.empty.${view}`)}
                      description={
                        q.trim() || owner || channel
                          ? t(`${K}.emptyFiltered`)
                          : undefined
                      }
                      action={
                        q.trim() || owner || channel ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setQ("");
                              set({ owner: null, channel: null });
                            }}
                          >
                            {t(`${K}.clearFilters`)}
                          </Button>
                        ) : undefined
                      }
                    />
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
                openOrder={params.get("order") === "1"}
                onOrderClosed={() => set({ order: null })}
                onClaimed={() => {
                  // Olingan murojaat endi «Meniki» da: operator shu ro'yxatda
                  // davom etadi, aks holda u ro'yxatdan yo'qolib qolardi.
                  if (scope === "unowned") set({ scope: "mine" });
                }}
                onSaved={() =>
                  // Buyurtma ochildi — murojaat yopildi, ro'yxatdagi keyingisi.
                  set({
                    id: items.find((i) => i.id !== selectedId)?.id ?? null,
                    order: null,
                  })
                }
              />
            ) : (
              <div className="hidden flex-1 items-center justify-center bg-muted/20 p-6 md:flex">
                {/* Bu yerda YOZISHMA ochiladi — rasm ham chat (garnitura sifat
                    qo'ng'iroqlarida ham, bu yerda ham turardi). */}
                <EmptyState
                  bare
                  scene="pickChat"
                  title={t(`${K}.pick`)}
                  description={t(`${K}.pickHint`)}
                />
              </div>
            )}
          </>
        )}
      </Card>

      {quickOpen ? (
        <QuickRepliesDialog onClose={() => setQuickOpen(false)} />
      ) : null}
      <InboxTabsGuideDialog
        open={tabsGuide}
        views={views}
        icons={VIEW_ICON}
        current={view}
        onClose={() => setTabsGuide(false)}
      />
      {callOpen || (callParam && canWorkPage) ? (
        <CallStartDialog
          initialPhone={callParam ?? ""}
          auto={!!callParam && params.get("auto") === "1"}
          onClose={() => {
            setCallOpen(false);
            set({ call: null, auto: null });
          }}
          onOpened={(id, order) => {
            setCallOpen(false);
            // «Jarayonda» — murojaat boshqa operatorniki bo'lsa ham shu
            // ro'yxatda turadi («Menda» da bo'lmasligi mumkin).
            set({
              call: null,
              auto: null,
              mode: null,
              view: "open",
              channel: null,
              owner: null,
              id,
              order: order ? "1" : null,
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
  // Mijoz oxirgi xabardan KEYIN so'rov yuborgan — qatorda yangi so'rov turadi.
  const submitted = item.source === "telegram" ? item.submittedAt : null;
  const last =
    submitted && inbox.lastMessage && submitted > inbox.lastMessage.at
      ? null
      : inbox.lastMessage;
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
  const at = last?.at ?? submitted ?? item.lastMissedCallAt ?? item.createdAt;
  const today = new Date(at).toDateString() === new Date(now).toDateString();
  // «Siz» — faqat o'zi yozgan bo'lsa: ilgari hamkasbining javobi ham «Siz:»
  // deb chiqardi. Muallifi noma'lum (Instagram ilovasidan) — old qo'shimchasiz.
  const author = !last || last.direction === "in"
    ? null
    : last.byAi
      ? t(`${K}.prefixAi`)
      : last.by?.id === userId
        ? t(`${K}.prefixYou`)
        : last.by?.fullName ?? null;
  const preview = last
    ? `${author ? `${author}: ` : ""}${
        last.text ||
        (last.hasAttachment ? t("orderRequests.instagram.attachment") : "")
      }`
    : requestSummary(item, t);
  const open = item.status === "pending";
  const due = item.callbackAt && open ? new Date(item.callbackAt) : null;
  // Holat — tab bilan BIR qoida (`inboxRowState`); «Operator kerak»
  // (AI o'tkazgan) — qo'shimcha belgi.
  const rowState = inboxRowState(item, now);
  const status =
    open && (item.aiHandoffAt ?? item.instagram?.aiHandoffAt)
      ? { text: t("orderRequests.instagram.handoffChip"), strong: true }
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
            {rowState ? (
              <span className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground/80">
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 rounded-full",
                    INBOX_VIEW_DOT[rowState],
                  )}
                />
                {t(`${K}.view.${rowState}`)}
              </span>
            ) : null}
            {rowState === "waiting" && inbox.waitingSince ? (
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
                {item.owner ? (
                  <UserAvatar
                    avatarUrl={item.owner.avatarUrl}
                    fullName={item.owner.fullName ?? "?"}
                    className="size-4"
                    fallbackClassName="bg-primary/10 text-[8px] font-semibold text-primary"
                  />
                ) : (
                  <UserRound className="size-3 shrink-0" />
                )}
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
  onClaimed,
  onSaved,
  openOrder,
  onOrderClosed,
  waitingSince,
  slaMinutes,
}: {
  id: string;
  waitingSince: string | null;
  slaMinutes: number;
  onBack: () => void;
  onOpen: (id: string) => void;
  onClaimed: () => void;
  onSaved: () => void;
  /** «Qo'ng'iroq keldi → Buyurtma ochish»: murojaat bilan birga forma ham. */
  openOrder: boolean;
  onOrderClosed: () => void;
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
    return <RequestWorkspaceLoading />;
  }
  const name = requestDisplayName(request, t);
  const open = request.status === "pending";
  const tel = toTelHref(request.customer.phoneNumber);
  const bothChannels = !!request.instagram && !!request.chatId;
  // Javob kutayotgan kanal o'zi ochiladi (ikkalasi kutsa — ko'proq kutgani):
  // birlashgan murojaatda javobsiz xabar yopiq tabda yashirinib qolardi.
  const waits = request.channelWaiting;
  const waitingChannel: "instagram" | "telegram" | null =
    !waits || (!waits.telegram && !waits.instagram)
      ? null
      : !waits.instagram || (waits.telegram && waits.telegram < waits.instagram)
        ? "telegram"
        : "instagram";
  const firstChannel: "instagram" | "telegram" =
    bothChannels && waitingChannel
      ? waitingChannel
      : request.instagram && (request.source === "instagram" || !request.chatId)
        ? "instagram"
        : "telegram";
  // Tab murojaat ochilganda BIR marta tanlanadi: aks holda operator Telegram'ga
  // javob yozgan zahoti ekran o'zi Instagram'ga sakrab ketardi.
  if (bothChannels && channelTab?.id !== request.id) {
    setChannelTab({ id: request.id, tab: firstChannel });
  }
  const shownChannel =
    bothChannels && channelTab?.id === request.id ? channelTab.tab : firstChannel;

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
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <SourceIcon source={request.source} className="size-3 shrink-0" />
              <span className="min-w-0 truncate">
              {requestSourceLabel(request, t)}
              {request.announcement
                ? `. ${t('orderRequests.fromAnnouncement', { title: request.announcement.title })}`
                : ''}
              {request.article
                ? `. ${t('orderRequests.fromArticle', { title: request.article.title })}`
                : ''}
              {request.instagram?.username
                ? `, @${request.instagram.username}`
                : ""}
              {request.customer.phoneNumber &&
              name !== formatPhoneOrDash(request.customer.phoneNumber)
                ? `, ${formatPhoneOrDash(request.customer.phoneNumber)}`
                : ""}
              </span>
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
            aria-label={t(`${K}.lead`)}
            onClick={() => setLeadOpen((v) => !v)}
          >
            <ClipboardList className="size-4" />
            <span className="hidden sm:inline">{t(`${K}.lead`)}</span>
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
                {waits?.[c] ? (
                  <span
                    role="img"
                    aria-label={t(`${K}.view.waiting`)}
                    className="size-2 rounded-full bg-red-500"
                  />
                ) : null}
              </Button>
            ))}
          </div>
        ) : null}
        <div className="min-h-0 flex-1">
          {shownChannel === "instagram" ? (
            <InstagramChatPanel
              request={request}
              canWork={canWork}
              fill
              onTelegram={
                bothChannels
                  ? () => setChannelTab({ id: request.id, tab: "telegram" })
                  : undefined
              }
            />
          ) : (
            <RequestTimelinePanel request={request} canWork={canWork} />
          )}
        </div>
      </div>

      {/* 4. Murojaat — keng ekranda; kichikda «Murojaat» tugmasi bilan. */}
      <aside
        className={cn(
          "w-80 shrink-0 flex-col gap-3 overflow-y-auto border-l border-border/60 p-3 pb-16 xl:static xl:flex xl:bg-muted/20",
          leadOpen
            ? "absolute inset-y-0 right-0 z-20 flex w-full max-w-sm bg-muted shadow-xl"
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
          onClaimed={onClaimed}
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
        <RequestWantFacts request={request} />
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
        href={orderHref ?? (openOrder && open && canWork ? buildOrderRequestOrderHref(request) : null)}
        title={name}
        source={requestSourceLabel(request, t)}
        quick={request.services.length > 0 || !!request.addressText || !!request.location}
        onClose={() => {
          setOrderHref(null);
          if (openOrder) onOrderClosed();
        }}
        onSaved={() => {
          setOrderHref(null);
          onSaved();
        }}
      />
    </div>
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
  onClaimed,
  state,
  children,
}: {
  request: OrderRequest;
  canWork: boolean;
  onRecord: () => void;
  onClaimed: () => void;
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
    <div className="grid gap-3 rounded-xl border border-border/60 bg-card p-3 shadow-sm">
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
                  .then(onClaimed)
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
 * Ochiq turgan murojaat chapdagi ro'yxatda YO'Q (boshqa bo'limda yoki filtr
 * bilan chiqib ketgan). Ilgari «Javob kutayotgan mijoz yo'q» yozuvi yonida
 * o'sha murojaatning yozishmasi turardi — qaysi biri rost, bilinmasdi.
 */
function NotInListBar({
  id,
  view,
  onGo,
}: {
  id: string;
  view: InboxView;
  onGo: (view: InboxView) => void;
}) {
  const { t } = useTranslation();
  const { data } = useOrderRequest(id);
  const other = data?.inboxView && data.inboxView !== view ? data.inboxView : null;
  if (!data) return null;
  return (
    <div className="mx-3 mb-2 flex items-center gap-2 rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs">
      <Info className="size-3.5 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 text-muted-foreground">
        {other
          ? t(`${K}.notInList.text`, { tab: t(`${K}.view.${other}`) })
          : t(`${K}.notInList.filtered`)}
      </p>
      {other ? (
        <button
          type="button"
          onClick={() => onGo(other)}
          className="shrink-0 font-medium text-primary hover:underline"
        >
          {t(`${K}.notInList.go`)}
        </button>
      ) : null}
    </div>
  );
}
