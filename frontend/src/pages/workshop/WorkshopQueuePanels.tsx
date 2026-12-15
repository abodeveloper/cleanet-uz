import { useMemo, type ReactNode } from "react";
import { CheckCircle2, ListOrdered, Loader2, Package } from "lucide-react";
import type { QueueItem, TasksSummary } from "@/modules/orders";
import { useTasksSummary } from "@/modules/orders";
import {
  PaginatedListView,
  ListToolbar,
  DateRangeFilter,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common";
import { useListFilters } from "@/hooks/useListFilters";
import { useUrlTabs } from "@/hooks/useUrlTabs";
import { queryKeys } from "@/api";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import {
  taskMainTabsList,
  taskMainTabsShell,
  taskMainTabsTrigger,
  taskMainTabsCountBadge,
} from "@/pages/tasks/TaskTabStyles";
import { QueueItemCard } from "@/pages/tasks/TaskCards";
import { SceneIllustration, washQueueScene } from "@/components/illustrations";

const WASHER_TABS = ["queued", "washing", "done"] as const;
const PACKAGER_TABS = ["queue", "packaging", "done"] as const;

type QueueLine = NonNullable<TasksSummary["queueLines"]>[number];

/** Yangi massiv har renderda yasalmasin — `useUrlTabs` uni bog'liqlik deb oladi. */
const NO_LINES: QueueLine[] = [];

/**
 * Bo'lim yorliqlari (egasi, 2026-12-15): ikki bo'limda ishlaydigan xodimda
 * gilam va parda bitta ro'yxatda aralashib turardi. Bitta bo'limdagi xodimga
 * chiqmaydi. Tanlov URL'da — bosqich almashsa ham, sahifa yangilansa ham qoladi.
 */
function useQueueLine(lines: QueueLine[] = NO_LINES) {
  const ids = useMemo(() => ["all", ...lines.map((l) => l.id)], [lines]);
  return useUrlTabs<string>("line", ids, "all");
}

function QueueLineTabs({
  lines,
  stage,
  value,
  onChange,
}: {
  lines: QueueLine[];
  stage: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const countOf = (line: QueueLine) =>
    stage === "washing" || stage === "packaging" ? line.active : line.waiting;
  const tabs = [
    {
      id: "all",
      name: t("operations.workshop.lineAll"),
      count: lines.reduce((total, line) => total + countOf(line), 0),
    },
    ...lines.map((line) => ({
      id: line.id,
      name: line.name ?? t("operations.workshop.lineNone"),
      count: countOf(line),
    })),
  ];
  return (
    <Tabs value={value} onValueChange={onChange}>
      <div className={segmentTabsShell}>
        <TabsList className={segmentTabsList}>
          {tabs.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id} className={segmentTabsTrigger}>
              {tab.name}
              <span className={segmentTabsCountBadge}>{tab.count}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </Tabs>
  );
}

function TaskStagePanel({
  stage,
  empty,
  withDateFilter,
  department,
  laborRole,
  illustration,
  lines = NO_LINES,
  line,
  onLine,
}: {
  stage: string;
  empty: string;
  /** Bo'sh navbat rasmi — holatga mos bo'lsa (`scene-rules.ts`). */
  illustration?: ReactNode;
  withDateFilter: boolean;
  department: "wash" | "pack";
  laborRole: "washer" | "packager";
  lines?: QueueLine[];
  line: string;
  onLine: (value: string) => void;
}) {
  const { t } = useTranslation();
  const filters = useListFilters(
    { period: "", dateFrom: "", dateTo: "" },
    300,
    undefined,
    { persistSearchInUrl: true, keyPrefix: `${stage}_` },
  );
  const dateRangeValue = {
    period: filters.filters.period,
    dateFrom: filters.filters.dateFrom,
    dateTo: filters.filters.dateTo,
  };

  const splitActive = stage === "washing" || stage === "packaging";
  // «Bajarilgan» — ish jurnali, u bo'limga ajratilmaydi.
  const byLine = lines.length > 1 && stage !== "done";
  const oneLine = byLine && line !== "all";
  const queueParams = {
    ...filters.params,
    stage,
    department,
    ...(oneLine ? { washLine: line } : {}),
  };

  return (
    <div className="space-y-4">
      {byLine ? (
        <QueueLineTabs lines={lines} stage={stage} value={line} onChange={onLine} />
      ) : null}
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t("tasks.queue.searchPlaceholder")}
        dateFilter={
          withDateFilter ? (
            <DateRangeFilter
              value={dateRangeValue}
              onChange={filters.setFilters}
              label={t("common.dateFilter.byDone")}
            />
          ) : undefined
        }
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      <PaginatedListView<QueueItem>
        bare
        queryKey={queryKeys.orders.workQueue(queueParams)}
        url="/orders/items/queue"
        params={queueParams}
        emptyTitle={empty}
        // «Hammasi yuvildi» rasmi bitta bo'lim bo'sh qolganda noto'g'ri bo'lardi.
        emptyIllustration={oneLine ? undefined : illustration}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(items) => {
          if (!splitActive) {
            return (
              <div className="space-y-4">
                {items.map((item) => (
                  <QueueItemCard
                    key={item.id}
                    item={item}
                    laborRole={laborRole}
                    showLine={byLine}
                  />
                ))}
              </div>
            );
          }

          const isMine = (item: QueueItem) =>
            stage === "washing"
              ? Boolean(item.isMyWash)
              : Boolean(item.isMyPackaging);
          const mine = items.filter(isMine);
          const joinable = items.filter((item) => !isMine(item));

          return (
            <div className="space-y-6">
              {mine.length > 0 ? (
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    {t("tasks.queue.sectionMyActive")}
                    <span className="ml-2 text-muted-foreground tabular-nums">
                      ({mine.length})
                    </span>
                  </h2>
                  <div className="space-y-4">
                    {mine.map((item) => (
                      <QueueItemCard
                        key={item.id}
                        item={item}
                        laborRole={laborRole}
                        showLine={byLine}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
              {joinable.length > 0 ? (
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    {t("tasks.queue.sectionJoinable")}
                    <span className="ml-2 text-muted-foreground tabular-nums">
                      ({joinable.length})
                    </span>
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t("tasks.queue.sectionJoinableHint")}
                  </p>
                  <div className="space-y-4">
                    {joinable.map((item) => (
                      <QueueItemCard
                        key={item.id}
                        item={item}
                        laborRole={laborRole}
                        showLine={byLine}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          );
        }}
      </PaginatedListView>
    </div>
  );
}

/** Yuvish bo‘limi — ish navbati (sarlavhasiz, bo‘lim sahifasi ichida). */
export function WasherQueuePanel() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs("tab", WASHER_TABS, "queued");
  const { data: tasksSummary } = useTasksSummary(true, "wash");
  const [line, setLine] = useQueueLine(tasksSummary?.queueLines);

  const stages = [
    {
      value: "queued" as const,
      icon: ListOrdered,
      label: t("tasks.queue.tabQueued"),
      short: t("tasks.queue.tabQueueShort"),
      empty: t("tasks.queue.emptyQueued"),
      count: tasksSummary?.queuedItems,
    },
    {
      value: "washing" as const,
      icon: Loader2,
      label: t("tasks.queue.tabWashing"),
      short: t("tasks.queue.tabWashing"),
      empty: t("tasks.queue.emptyWashing"),
      count: tasksSummary?.washingItems,
    },
    {
      value: "done" as const,
      icon: CheckCircle2,
      label: t("tasks.queue.tabDone"),
      short: t("tasks.queue.tabDoneShort"),
      empty: t("tasks.queue.emptyDone"),
      count: tasksSummary?.doneItems,
    },
  ];

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
      <div className={taskMainTabsShell}>
        <TabsList className={taskMainTabsList}>
          {stages.map(({ value, icon: Icon, label, short, count }) => (
            <TabsTrigger
              key={value}
              value={value}
              className={cn(taskMainTabsTrigger, "max-sm:gap-1.5 max-sm:px-2")}
            >
              {/* Telefonda qisqa nom, ikonkasiz: to'liq nomlar bilan uchinchi
                  tab ekrandan chiqib, ko'rinmay qolardi (foydalanuvchi ko'rsatgan). */}
              <Icon className="size-4 max-sm:hidden" />
              <span className="sm:hidden">{short}</span>
              <span className="max-sm:hidden">{label}</span>
              {typeof count === "number" && (
                <span className={taskMainTabsCountBadge}>{count}</span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {stages.map(({ value, empty }) => (
        <TabsContent key={value} value={value} className="mt-5 space-y-4">
          <TaskStagePanel
            stage={value}
            empty={empty}
            withDateFilter={value !== "washing"}
            department="wash"
            laborRole="washer"
            lines={tasksSummary?.queueLines}
            line={line}
            onLine={setLine}
            illustration={
              value === "queued" ? (
                <SceneIllustration scene={washQueueScene(tasksSummary?.doneToday)} />
              ) : undefined
            }
          />
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** Qadoqlash bo‘limi — ish navbati. */
export function PackagerQueuePanel() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs("tab", PACKAGER_TABS, "queue");
  const { data: tasksSummary } = useTasksSummary(true, "pack");
  const [line, setLine] = useQueueLine(tasksSummary?.queueLines);

  const stages = [
    {
      value: "queue" as const,
      icon: Package,
      label: t("tasks.queue.tabPackagingQueue"),
      short: t("tasks.queue.tabQueueShort"),
      empty: t("tasks.queue.emptyPackagingQueue"),
      count: tasksSummary?.queueItems,
    },
    {
      value: "packaging" as const,
      icon: Loader2,
      label: t("tasks.queue.tabPackaging"),
      short: t("tasks.queue.tabPackaging"),
      empty: t("tasks.queue.emptyPackaging"),
      count: tasksSummary?.packagingItems,
    },
    {
      value: "done" as const,
      icon: CheckCircle2,
      label: t("tasks.queue.tabDone"),
      short: t("tasks.queue.tabDoneShort"),
      empty: t("tasks.queue.emptyDone"),
      count: tasksSummary?.doneItems,
    },
  ];

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
      <div className={taskMainTabsShell}>
        <TabsList className={taskMainTabsList}>
          {stages.map(({ value, icon: Icon, label, short, count }) => (
            <TabsTrigger
              key={value}
              value={value}
              className={cn(taskMainTabsTrigger, "max-sm:gap-1.5 max-sm:px-2")}
            >
              {/* Telefonda qisqa nom, ikonkasiz: to'liq nomlar bilan uchinchi
                  tab ekrandan chiqib, ko'rinmay qolardi (foydalanuvchi ko'rsatgan). */}
              <Icon className="size-4 max-sm:hidden" />
              <span className="sm:hidden">{short}</span>
              <span className="max-sm:hidden">{label}</span>
              {typeof count === "number" && (
                <span className={taskMainTabsCountBadge}>{count}</span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {stages.map(({ value, empty }) => (
        <TabsContent key={value} value={value} className="mt-5 space-y-4">
          <TaskStagePanel
            stage={value}
            empty={empty}
            withDateFilter={value !== "packaging"}
            department="pack"
            laborRole="packager"
            lines={tasksSummary?.queueLines}
            line={line}
            onLine={setLine}
          />
        </TabsContent>
      ))}
    </Tabs>
  );
}
