import { Link } from "react-router-dom";
import {
  ArrowRight,
  MapPinned,
  Package,
  type LucideIcon,
} from "lucide-react";
import type {
  WorkshopLocationArea,
  WorkshopLocationItem,
  WorkshopLocationSection,
} from "@/modules/orders";
import {
  formatShortId,
  physicalLocationIcon,
  useDryingLocations,
  useIntakeLocations,
  usePackagingRacks,
  useWorkshopLocationCounts,
} from "@/modules/orders";
import {
  PaginatedListView,
  ListToolbar,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SlotMapBrowse } from "@/components/orders/SlotMapBrowse";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { useListFilters } from "@/hooks/useListFilters";
import { useLabels, useTranslation } from "@/i18n";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { formatItemMeasure } from "@/pages/tasks/task-card.utils";
import { cn } from "@/lib/utils";
import type { WorkshopDepartment } from "./department";

const WASH_SECTIONS = ["drying", "intake"] as const;
const PACK_SECTIONS = ["packaging_rack"] as const;

const SECTION_ICON: Record<WorkshopLocationSection, LucideIcon> = {
  drying: physicalLocationIcon("drying_location"),
  packaging_rack: physicalLocationIcon("packaging_rack"),
  intake: physicalLocationIcon("intake_location"),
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

/** Bo‘limdagi jismoniy joylar — zaxira (ish navbati emas). */
export function WorkshopLocationsPanel({
  department,
}: {
  department: WorkshopDepartment;
}) {
  const { t } = useTranslation();
  const allowed = sectionsFor(department);
  const fallback = defaultSection(department);

  const filters = useListFilters(
    { section: "", area: "", slot: "" },
    300,
    undefined,
    { persistSearchInUrl: true },
  );

  const rawSection = filters.filters.section || fallback;
  const section = (
    allowed.includes(rawSection as WorkshopLocationSection)
      ? rawSection
      : fallback
  ) as WorkshopLocationSection;
  const slot = filters.filters.slot || "";

  const { data: counts } = useWorkshopLocationCounts();
  /*
   * Bosqichda bir nechta joy hududi bo'lsa («Umumiy quritish», «Rotor
   * quritish») xarita bittasini ko'rsatadi: ikkalasida ham «A» bo'lishi
   * mumkin, aralash xarita qaysi «A» ekanini aytmasdi.
   */
  const areas =
    counts?.areas[section === "packaging_rack" ? "packagingRack" : section] ??
    [];
  const areaId = areas.some((a) => a.id === filters.filters.area)
    ? filters.filters.area
    : (areas[0]?.id ?? null);
  const showAreaPicker = areas.length > 1;

  const dryingMap = useDryingLocations(section === "drying", areaId);
  const rackMap = usePackagingRacks(section === "packaging_rack", areaId);
  const intakeMap = useIntakeLocations(section === "intake", areaId);

  const mapQuery =
    section === "drying"
      ? dryingMap
      : section === "packaging_rack"
        ? rackMap
        : intakeMap;

  const params = {
    ...filters.params,
    area: undefined,
    section,
    // Bitta hudud bo'lsa filtr yo'q — eski (hududi o'chirilgan) yozuvlar ham
    // ro'yxatdan yo'qolmasin.
    areaId: showAreaPicker ? (areaId ?? undefined) : undefined,
    slot: slot || undefined,
  };

  const setSection = (value: WorkshopLocationSection) => {
    filters.setFilters({
      section: (value === fallback
        ? ""
        : value) as typeof filters.filters.section,
      area: "",
      slot: "",
    });
  };

  const stage =
    section === "packaging_rack"
      ? "rack"
      : section === "drying"
        ? "drying"
        : "intake";
  const areaLabel = (area: WorkshopLocationArea) =>
    area.id === "default" ? t(`placeAreas.defaultName.${stage}`) : area.name;

  const sectionCount = (key: WorkshopLocationSection) => {
    if (!counts) return null;
    return key === "packaging_rack" ? counts.packagingRack : counts[key];
  };

  const showSectionPicker = allowed.length > 1;

  return (
    <div className="space-y-6">
      {showSectionPicker ? (
        <div
          className={cn(
            "grid gap-3",
            allowed.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3",
          )}
        >
          {allowed.map((key) => {
            const Icon = SECTION_ICON[key];
            const active = section === key;
            const count = sectionCount(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                aria-pressed={active}
                className={cn(
                  "group relative overflow-hidden rounded-2xl border p-4 text-left transition-all duration-200",
                  "motion-safe:hover:-translate-y-0.5",
                  active
                    ? "border-primary bg-primary/5 shadow-md shadow-primary/10 ring-2 ring-primary/20 dark:bg-primary/10"
                    : "border-border/80 bg-card hover:border-border hover:bg-muted/30",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      "flex size-11 items-center justify-center rounded-xl transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground group-hover:text-foreground",
                    )}
                  >
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {count != null ? (
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-sm font-bold tabular-nums",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {count}
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 text-sm font-semibold tracking-tight">
                  {t(`tasks.workshopLocations.section.${key}`)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {t(`tasks.workshopLocations.sectionHint.${key}`)}
                </p>
              </button>
            );
          })}
        </div>
      ) : null}

      {showAreaPicker && areaId ? (
        <Tabs
          value={areaId}
          onValueChange={(value) =>
            filters.setFilters({
              area: value === areas[0]?.id ? "" : value,
              slot: "",
            })
          }
        >
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {areas.map((area) => (
                <TabsTrigger
                  key={area.id}
                  value={area.id}
                  className={segmentTabsTrigger}
                >
                  <span className="truncate">{areaLabel(area)}</span>
                  {area.active ? null : (
                    <span className="text-xs opacity-75">
                      · {t("placeAreas.offBadge")}
                    </span>
                  )}
                  <span className={segmentTabsCountBadge}>
                    {area.itemCount}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight">
              {showSectionPicker
                ? t("tasks.workshopLocations.mapTitle")
                : t(`tasks.workshopLocations.section.${section}`)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {slot
                ? t("tasks.workshopLocations.mapFiltered", { code: slot })
                : showSectionPicker
                  ? t("tasks.workshopLocations.mapHint")
                  : t(`tasks.workshopLocations.sectionHint.${section}`)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!showSectionPicker && counts ? (
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-bold tabular-nums text-muted-foreground">
                {sectionCount(section)}
              </span>
            ) : null}
            {slot ? (
              <button
                type="button"
                className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                onClick={() => filters.setFilter("slot", "")}
              >
                {t("tasks.workshopLocations.clearSlot", { code: slot })}
              </button>
            ) : null}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <SlotMapBrowse
            map={mapQuery.data}
            isLoading={mapQuery.isLoading}
            value={slot}
            onChange={(code) => filters.setFilter("slot", code)}
          />
        </div>
      </section>

      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t("tasks.workshopLocations.searchPlaceholder")}
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />

      <PaginatedListView<WorkshopLocationItem>
        bare
        queryKey={["orders", "workshop-locations", params]}
        url="/orders/workshop-locations"
        params={params}
        emptyTitle={t(
          slot
            ? "tasks.workshopLocations.emptySlot"
            : "tasks.workshopLocations.empty",
          slot ? { code: slot } : undefined,
        )}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(items) => (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => (
              <WorkshopLocationCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}

function WorkshopLocationCard({ item }: { item: WorkshopLocationItem }) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();
  const slot = item.slotCode?.trim() || "—";
  const measure = formatItemMeasure(item, t);

  return (
    <Link
      to={`/orders/${item.orderId}`}
      className={cn(
        "group flex gap-3 overflow-hidden rounded-2xl border border-border/80 bg-card p-3.5 shadow-sm transition-all duration-200",
        "hover:border-border hover:shadow-md motion-safe:hover:-translate-y-0.5",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        item.orderIsUrgent && "border-destructive/35",
      )}
    >
      <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/15">
        <MapPinned className="mb-0.5 size-3.5 opacity-80" aria-hidden />
        <span className="text-sm font-bold leading-none tracking-tight">
          {slot}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold tracking-tight">
            № {item.orderNumber}
          </span>
          <Badge variant="muted" className="font-mono text-[10px]">
            {formatShortId(item.shortId)}
          </Badge>
          <StatusBadge status={item.itemStatus} labels={orderStatus} />
        </div>
        <OrderBadges
          orderType={item.orderType}
          isUrgent={item.orderIsUrgent}
          reason={item.orderUrgentReason}
        />
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
          <span className="inline-flex max-w-full items-center gap-1 truncate text-foreground">
            <Package className="size-3 shrink-0 opacity-70" aria-hidden />
            <span className="truncate">{item.serviceName}</span>
          </span>
          {item.customerFullName ? (
            <span className="truncate">{item.customerFullName}</span>
          ) : null}
          {measure ? (
            <span className="tabular-nums text-foreground">{measure}</span>
          ) : null}
        </div>
      </div>

      <ArrowRight
        className="mt-1 size-4 shrink-0 text-muted-foreground/50 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-foreground"
        aria-hidden
      />
    </Link>
  );
}
