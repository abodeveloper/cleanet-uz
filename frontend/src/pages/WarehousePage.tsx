import { Archive } from "lucide-react";
import type { WarehouseOrder } from "@/modules/orders";
import { useWarehouseCounts } from "@/modules/orders";
import { SceneIllustration, storageScene } from "@/components/illustrations";
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  FilterCountChips,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useListFilters } from "@/hooks/useListFilters";
import { useTranslation } from "@/i18n";
import { WarehouseCard } from "./tasks/WarehouseCards";

const URGENCY_FILTERS = ["all", "overdue", "today", "upcoming"] as const;

/**
 * OMBOR — ikki xil ish bitta sahifada, lekin ARALASHMAYDI:
 *
 *   • «Omborga qo'yish» — hali javonga qo'yilmagan buyurtmalar
 *     (`pending_storage`). Bu BAJARILADIGAN navbat, sidebar badge'i ham
 *     shuni sanaydi.
 *   • «Omborda» — javonda turgan zaxira (`in_storage`). Bu yerda ish
 *     yo'q, mijoz so'raganda yetkazish rejalashtiriladi.
 *
 * Ilgari ikkalasi bitta ro'yxatda aralashib turardi va faqat «Holat»
 * dropdown'i orqali ajratilardi — ya'ni odam qaysi qatorni qo'yishi,
 * qaysinisi allaqachon javonda turganini kartani o'qib chiqmaguncha
 * bilmasdi.
 *
 * **Ikkala bo'lim ham sahifani ocha oladigan HAR KIMGA ko'rinadi.**
 * Javonga qo'ygan odam o'sha javondan buyumni topishi ham kerak: uni
 * faqat «qo'yish» navbatiga qamab qo'yish — omborni boshqaradigan odamga
 * omborni ko'rsatmaslik demakdir. Ilgari shu qamov ROL bo'yicha edi
 * (`role === 'packager'`), holbuki omborga qo'yish huquqi SOZLAMADAN
 * keladi: bir xil huquqli yuvuvchi ikkala bo'limni ko'rar, qadoqlovchi
 * esa bo'sh sahifaga tushib qolardi.
 */
export function WarehousePage() {
  const { t } = useTranslation();
  const filters = useListFilters({ status: "", urgency: "" }, 300, undefined, {
    persistSearchInUrl: true,
  });

  /*
   * Odatiy bo'lim — «Omborga qo'yish»: sahifaga sidebar badge'i olib
   * keladi va u aynan shu navbatni sanaydi. Zaxira bir bosishda.
   */
  const stage = filters.filters.status || "pending_storage";

  const params = { ...filters.params, status: stage };
  // Bo'lim — FILTR emas: bo'sh bo'limda «Natija topilmadi» emas, bo'sh holat chiqsin.
  const narrowed = Boolean(filters.search.trim() || filters.filters.urgency);

  // Muddat sonlari tanlangan bo'lim ichida, bo'lim sonlari esa undan
  // mustaqil — shuning uchun bitta so'rovda ikkalasi ham keladi.
  const { data: counts } = useWarehouseCounts({ status: stage });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("tasks.warehouse.title")}
        description={t("tasks.warehouse.description")}
        icon={Archive}
      />

      <div className={segmentTabsShell}>
        <Tabs
          value={stage}
          onValueChange={(value) => filters.setFilter("status", value)}
        >
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="pending_storage" className={segmentTabsTrigger}>
              {t("tasks.warehouse.stage.pending")}
              {counts ? (
                <span className={segmentTabsCountBadge}>
                  {counts.pendingStorage}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="in_storage" className={segmentTabsTrigger}>
              {t("tasks.warehouse.stage.stored")}
              {counts ? (
                <span className={segmentTabsCountBadge}>
                  {counts.inStorage}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t("tasks.warehouse.searchPlaceholder")}
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />

      <FilterCountChips
        activeValue={filters.filters.urgency}
        onSelect={(value) => filters.setFilter("urgency", value)}
        items={URGENCY_FILTERS.map((key) => ({
          value: key === "all" ? "" : key,
          label: t(`tasks.warehouse.filters.${key}`),
          count: counts
            ? key === "all"
              ? counts.total
              : counts[key]
            : undefined,
        }))}
      />

      <PaginatedListView<WarehouseOrder>
        bare
        queryKey={["orders", "warehouse", params]}
        url="/orders/warehouse"
        params={params}
        emptyTitle={t(
          stage === "pending_storage"
            ? "tasks.warehouse.emptyPending"
            : "tasks.warehouse.emptyStored",
        )}
        emptyIllustration={
          <SceneIllustration scene={storageScene(stage === "in_storage" ? "in_storage" : "pending_storage", counts?.inStorage)} />
        }
        hasActiveFilters={narrowed}
        onClearFilters={filters.clearAll}
      >
        {(orders) => (
          <div className="space-y-4">
            {orders.map((order) => (
              <WarehouseCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}
