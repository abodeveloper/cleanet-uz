import { useRouter, type Href } from "expo-router";
import { IncentiveStrip } from '~/features/incentives/IncentiveStrip';
import {
  Archive,
  ClipboardList,
  MapPin,
  MapPinned,
  Package,
  Sun,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import type {
  QueueItem,
  WorkshopLocationItem,
  WorkshopLocationSection,
} from "@/modules/orders";
import {
  formatShortId,
  useDryingLocations,
  useIntakeLocations,
  usePackagingRacks,
  useTasksSummary,
  useWorkshopLocationCounts,
} from "@/modules/orders";
import { queryKeys } from "~/api";
import {
  Badge,
  Card,
  InfiniteList,
  ScreenHeader,
  SearchField,
  SegmentedControl,
  Text,
  type SegmentOption,
} from '~/components/ui';
import { SlotMapBrowse } from '~/features/orders/SlotMapBrowse';
import { QueueItemCard } from '~/features/tasks/QueueItemCard';
import { useTranslation } from '~/i18n';
import { formatMeasureValue, formatSqMeterLabel } from '~/lib/format';
import { canAccessWorkshopDepartment } from '~/lib/role-access';
import { cn } from '~/lib/utils';
import { useDebouncedValue } from '~/lib/use-debounced-value';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';
import { useCurrentRole } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

export type WorkshopDepartment = "wash" | "pack";

const WASH_SECTIONS = ["drying", "intake"] as const;
const PACK_SECTIONS = ["packaging_rack"] as const;

const SECTION_ICON: Record<WorkshopLocationSection, LucideIcon> = {
  drying: Sun,
  packaging_rack: Archive,
  intake: MapPin,
};

function sectionsFor(
  department: WorkshopDepartment,
): readonly WorkshopLocationSection[] {
  return department === "wash" ? WASH_SECTIONS : PACK_SECTIONS;
}

function defaultSection(
  department: WorkshopDepartment,
): WorkshopLocationSection {
  return department === "wash" ? "drying" : "packaging_rack";
}

/**
 * Sex bo‘limi — odatiy sirt NAVBAT (bosqich segmenti og‘ir).
 * Joylar — sarlavhadagi tugma; ikkinchi tab qatori yo‘q.
 */
export function WorkshopLocationsScreen({
  department,
}: {
  department: WorkshopDepartment;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const colors = useThemeColors();
  const canView = canAccessWorkshopDepartment(role, department);

  const filters = useListFilters<{ view: string }>({ view: '' });
  const view = filters.filters.view === 'locations' ? 'locations' : 'queue';
  const onLocations = view === 'locations';

  const { data: locationCounts } = useWorkshopLocationCounts(canView);
  const locationsTotal =
    department === 'wash'
      ? (locationCounts?.drying ?? 0) + (locationCounts?.intake ?? 0)
      : (locationCounts?.packagingRack ?? 0);

  useEffect(() => {
    if (role && !canView) router.replace('/');
  }, [canView, role, router]);

  if (!canView) return null;

  return (
    <>
      <ScreenHeader
        title={t(`tasks.workshopLocations.title.${department}`)}
        subtitle={t(`tasks.workshopLocations.departmentHint.${department}`)}
        right={
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              filters.setFilter('view', onLocations ? '' : 'locations')
            }
            className="h-10 flex-row items-center gap-1.5 rounded-full border border-border bg-card px-3"
          >
            {onLocations ? (
              <ClipboardList size={16} color={colors.foreground} />
            ) : (
              <MapPinned size={16} color={colors.foreground} />
            )}
            <Text className="text-sm font-medium">
              {onLocations
                ? t('tasks.workshopLocations.view.work')
                : t(`tasks.workshopLocations.view.stock.${department}`)}
            </Text>
            {!onLocations && locationCounts != null ? (
              <Text className="text-xs font-semibold tabular-nums text-muted-foreground">
                {locationsTotal}
              </Text>
            ) : null}
          </Pressable>
        }
      />

      {onLocations ? (
        <LocationsPanel department={department} />
      ) : (
        <QueuePanel department={department} />
      )}
    </>
  );
}

function QueuePanel({ department }: { department: WorkshopDepartment }) {
  const { t } = useTranslation();
  const { data: summary } = useTasksSummary(true, department);
  const role = department === "wash" ? "washer" : "packager";

  const stages: SegmentOption[] =
    department === "wash"
      ? [
          {
            value: "queued",
            label: t("tasks.queue.tabQueued"),
            count: summary?.queuedItems,
          },
          {
            value: "washing",
            label: t("tasks.queue.tabWashing"),
            count: summary?.washingItems,
          },
          {
            value: "done",
            label: t("tasks.queue.tabDone"),
            count: summary?.doneItems,
          },
        ]
      : [
          {
            value: "queue",
            label: t("tasks.queue.tabPackagingQueue"),
            count: summary?.queueItems,
          },
          {
            value: "packaging",
            label: t("tasks.queue.tabPackaging"),
            count: summary?.packagingItems,
          },
          {
            value: "done",
            label: t("tasks.queue.tabDone"),
            count: summary?.doneItems,
          },
        ];

  const [stage, setStage] = useState(stages[0]?.value ?? "queued");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 400);

  const list = useInfiniteList<QueueItem>(
    queryKeys.orders.workQueue({ stage, department }),
    "/orders/items/queue",
    { params: { stage, department, search: debounced || undefined } },
  );

  const splitActive = stage === "washing" || stage === "packaging";

  return (
    <>
      <View className="gap-3 bg-background px-4 pb-2">
        {/* Rag'bat progressi — yuvish navbati tepasida (web bilan bir xil joy). */}
        {department === "wash" ? (
          <IncentiveStrip metrics={["washed_area"]} />
        ) : department === "pack" ? (
          <IncentiveStrip metrics={["packed_area"]} />
        ) : null}
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={t("tasks.queue.searchPlaceholder")}
        />
        <SegmentedControl value={stage} onChange={setStage} options={stages} />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<QueueItem>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(item) => item.id}
          renderItem={(item, index) => {
            const isMine =
              role === "washer"
                ? Boolean(item.isMyWash)
                : Boolean(item.isMyPackaging);
            const prev = index > 0 ? list.items[index - 1] : null;
            const prevMine = prev
              ? role === "washer"
                ? Boolean(prev.isMyWash)
                : Boolean(prev.isMyPackaging)
              : null;
            const showMyHeader =
              splitActive && isMine && (index === 0 || prevMine === false);
            const showJoinHeader =
              splitActive && !isMine && (index === 0 || prevMine === true);

            return (
              <View className="gap-2">
                {showMyHeader ? (
                  <Text variant="caption" className="px-1 font-semibold">
                    {t("tasks.queue.sectionMyActive")}
                  </Text>
                ) : null}
                {showJoinHeader ? (
                  <View className="gap-0.5 px-1">
                    <Text variant="caption" className="font-semibold">
                      {t("tasks.queue.sectionJoinable")}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {t("tasks.queue.sectionJoinableHint")}
                    </Text>
                  </View>
                ) : null}
                <QueueItemCard
                  item={item}
                  role={role}
                  stage={
                    stage as
                      | "queued"
                      | "washing"
                      | "queue"
                      | "packaging"
                      | "done"
                  }
                />
              </View>
            );
          }}
          emptyIcon={ClipboardList}
          emptyTitle={t("tasks.queue.empty")}
          hasActiveFilters={Boolean(search.trim())}
          onClearFilters={() => setSearch("")}
        />
      </View>
    </>
  );
}

function LocationsPanel({ department }: { department: WorkshopDepartment }) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const allowed = sectionsFor(department);
  const fallback = defaultSection(department);

  const filters = useListFilters<{ section: string; slot: string }>({
    section: "",
    slot: "",
  });

  const rawSection = filters.filters.section || fallback;
  const section = (
    allowed.includes(rawSection as WorkshopLocationSection)
      ? rawSection
      : fallback
  ) as WorkshopLocationSection;
  const slot = filters.filters.slot || "";
  const showSectionPicker = allowed.length > 1;

  const { data: counts } = useWorkshopLocationCounts(true);
  const dryingMap = useDryingLocations(section === "drying");
  const rackMap = usePackagingRacks(section === "packaging_rack");
  const intakeMap = useIntakeLocations(section === "intake");
  const mapQuery =
    section === "drying"
      ? dryingMap
      : section === "packaging_rack"
        ? rackMap
        : intakeMap;

  const params = {
    ...filters.params,
    section,
    slot: slot || undefined,
  };

  const list = useInfiniteList<WorkshopLocationItem>(
    queryKeys.orders.workshopLocations(params),
    "/orders/workshop-locations",
    { params },
  );

  const sectionCount = (key: WorkshopLocationSection) => {
    if (!counts) return null;
    return key === "packaging_rack" ? counts.packagingRack : counts[key];
  };

  return (
    <>
      <View className="gap-3 bg-background px-4 pb-2">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t("tasks.workshopLocations.searchPlaceholder")}
        />

        {showSectionPicker ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2.5"
          >
            {allowed.map((key) => {
              const Icon = SECTION_ICON[key];
              const active = section === key;
              const count = sectionCount(key);
              return (
                <Pressable
                  key={key}
                  onPress={() =>
                    filters.setFilters({
                      section: key === fallback ? "" : key,
                      slot: "",
                    })
                  }
                  className={cn(
                    "w-44 rounded-2xl border p-3.5",
                    active
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card",
                  )}
                >
                  <View className="flex-row items-start justify-between">
                    <View
                      className={cn(
                        "size-10 items-center justify-center rounded-xl",
                        active ? "bg-primary" : "bg-muted",
                      )}
                    >
                      <Icon
                        size={18}
                        color={
                          active
                            ? colors.primaryForeground
                            : colors.mutedForeground
                        }
                      />
                    </View>
                    {count != null ? (
                      <View
                        className={cn(
                          "rounded-full px-2 py-0.5",
                          active ? "bg-primary" : "bg-muted",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-xs font-bold",
                            active
                              ? "text-primary-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {count}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text className="mt-2.5 text-sm font-semibold">
                    {t(`tasks.workshopLocations.section.${key}`)}
                  </Text>
                  <Text
                    className="mt-0.5 text-[11px] leading-4 text-muted-foreground"
                    numberOfLines={2}
                  >
                    {t(`tasks.workshopLocations.sectionHint.${key}`)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <View className="gap-2 rounded-2xl border border-border bg-card p-3.5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1">
              <Text className="text-sm font-semibold">
                {showSectionPicker
                  ? t("tasks.workshopLocations.mapTitle")
                  : t(`tasks.workshopLocations.section.${section}`)}
              </Text>
              <Text className="mt-0.5 text-xs text-muted-foreground">
                {slot
                  ? t("tasks.workshopLocations.mapFiltered", { code: slot })
                  : showSectionPicker
                    ? t("tasks.workshopLocations.mapHint")
                    : t(`tasks.workshopLocations.sectionHint.${section}`)}
              </Text>
            </View>
            {slot ? (
              <Pressable
                onPress={() => filters.setFilter("slot", "")}
                className="rounded-full border border-border bg-background px-3 py-1.5"
              >
                <Text className="text-xs font-medium">
                  {t("tasks.workshopLocations.clearSlot", { code: slot })}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <SlotMapBrowse
            map={mapQuery.data}
            value={slot}
            onChange={(code) => filters.setFilter("slot", code)}
          />
        </View>
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<WorkshopLocationItem>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(item) => item.id}
          renderItem={(item) => (
            <LocationCard
              item={item}
              onPress={() => router.push(`/orders/${item.orderId}` as Href)}
            />
          )}
          emptyIcon={MapPinned}
          emptyTitle={t(
            slot
              ? "tasks.workshopLocations.emptySlot"
              : "tasks.workshopLocations.empty",
            slot ? { code: slot } : undefined,
          )}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}

function locationMeasure(
  item: WorkshopLocationItem,
  t: (key: string, params?: Record<string, string | number>) => string,
): string | null {
  if (item.unitType === "piece") {
    return t("tasks.fields.pieceCount", { count: item.quantity ?? 1 });
  }
  if (item.unitType === "kg") {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : null;
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || null
  );
}

function LocationCard({
  item,
  onPress,
}: {
  item: WorkshopLocationItem;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const slot = item.slotCode?.trim().toUpperCase() || "—";
  const measure = locationMeasure(item, t);

  return (
    <Card onPress={onPress} className="mx-4 mb-3">
      <View className="flex-row gap-3 p-3.5">
        <View className="size-14 items-center justify-center rounded-2xl bg-primary">
          <MapPinned size={14} color={colors.primaryForeground} />
          <Text className="mt-0.5 text-sm font-bold text-primary-foreground">
            {slot}
          </Text>
        </View>
        <View className="min-w-0 flex-1 gap-1.5">
          <View className="flex-row flex-wrap items-center gap-1.5">
            <Text className="text-base font-semibold">#{item.orderNumber}</Text>
            <Badge label={formatShortId(item.shortId)} tone="neutral" />
            {item.orderIsUrgent ? (
              <Badge label={t("orderUrgent.badge")} tone="destructive" />
            ) : null}
            {item.orderType === "express" ? (
              <Badge label={t("orderType.express")} tone="warning" />
            ) : null}
          </View>
          <View className="flex-row flex-wrap items-center gap-x-2.5 gap-y-1">
            <View className="flex-row items-center gap-1">
              <Package size={13} color={colors.mutedForeground} />
              <Text className="text-sm text-foreground">
                {item.serviceName}
              </Text>
            </View>
            {measure ? (
              <Text className="text-sm tabular-nums text-foreground">
                {measure}
              </Text>
            ) : null}
            {item.customerFullName ? (
              <Text className="text-sm text-muted-foreground">
                {item.customerFullName}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </Card>
  );
}
