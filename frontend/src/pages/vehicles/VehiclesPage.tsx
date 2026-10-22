import { useCallback, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  BarChart3,
  Car,
  CircleParking,
  Map as MapIcon,
  Navigation,
  Plus,
  Settings2,
  TriangleAlert,
} from "lucide-react";
import {
  useDriversLive,
  useVehicleDayHistory,
  useVehicles,
} from "@/modules/driver-tracking";
import {
  LoadingState,
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FleetMap } from "@/components/vehicles/FleetMap";
import { VehicleArchiveDialog } from "@/components/vehicles/VehicleArchiveDialog";
import { VehicleDetailPanel } from "@/components/vehicles/VehicleDetailPanel";
import { VehicleFormDialog } from "@/components/vehicles/VehicleFormDialog";
import { VehicleListPanel } from "@/components/vehicles/VehicleListPanel";
import { VehicleReportView } from "@/components/vehicles/VehicleReportView";
import { VehicleRulesDialog } from "@/components/vehicles/VehicleRulesDialog";
import {
  matchesVehicleFilter,
  vehicleStatus,
  type VehicleFilter,
} from "@/modules/driver-tracking";
import { canManageVehicles } from "@/lib/role-access";
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from "@/modules/companies";
import { MetricCard } from "@/pages/dashboard/_components";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { useTranslation } from "@/i18n";

/** Toshkent biznes kuni — `YYYY-MM-DD`. */
function todayKey() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(
    new Date(),
  );
}

/**
 * «Mashinalar» — tizimning boshqa sahifalari shaklida: sarlavha va
 * «Mashina qo'shish», ko'rsatkich kartalari (bosilsa filtr), ostida xarita
 * va o'ng panel. Panel uch holatda: ro'yxat → mashina → forma
 * (qo'shish/tahrir). Holat URL'da (`/vehicles`, `/vehicles/:id`,
 * `/vehicles/new`, `/vehicles/settings`, `?edit=1`) — orqaga tugmasi va
 * havola ishlaydi. Ikkinchi bo'lim — oylik hisobot (`/vehicles/report?month=`).
 */
export function VehiclesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canEdit = canManageVehicles(role, perms, allowedActions);
  const {
    data: vehicles = [],
    isLoading,
    dataUpdatedAt: now,
  } = useVehicles(true);
  const { data: live } = useDriversLive();

  const creating = id === "new" && canEdit;
  const archiveView = id === "archive";
  const rulesView = id === "settings" && canEdit;
  const reportView = id === "report";
  const reportMonth = params.get("month") ?? todayKey().slice(0, 7);
  const selectedId =
    id && !["new", "archive", "settings", "report"].includes(id) ? id : null;
  const selected = selectedId
    ? (vehicles.find((v) => v.id === selectedId) ?? null)
    : null;
  const editing = Boolean(selected && params.get("edit") && canEdit);
  const today = todayKey();
  // Tanlangan kun — mashina almashganda bugunga qaytadi.
  const [dayPick, setDayPick] = useState<{
    vehicleId: string | null;
    day: string;
  }>({
    vehicleId: null,
    day: today,
  });
  const day = dayPick.vehicleId === selectedId ? dayPick.day : today;
  const history = useVehicleDayHistory(
    selected?.tracker ? selected.id : null,
    day,
  );

  const select = useCallback(
    (vid: string) => navigate(`/vehicles/${vid}`),
    [navigate],
  );
  const toList = () => navigate("/vehicles");

  const [filter, setFilter] = useState<VehicleFilter>("all");
  const statuses = useMemo(
    () => new Map(vehicles.map((v) => [v.id, vehicleStatus(t, v, now)])),
    [vehicles, now, t],
  );
  const count = (f: VehicleFilter) =>
    vehicles.filter((v) => matchesVehicleFilter(f, statuses.get(v.id)!)).length;
  // Xarita ham ro'yxat bilan bir xil filtrlanadi; tanlangan mashina doim ko'rinadi.
  const shown = vehicles.filter(
    (v) =>
      v.id === selectedId || matchesVehicleFilter(filter, statuses.get(v.id)!),
  );
  const noTracker = vehicles.filter((v) => !v.tracker).length;
  const pickFilter = (f: VehicleFilter) => {
    setFilter((cur) => (cur === f ? "all" : f));
    if (id) toList();
  };

  // O'ng panel — faqat ro'yxat yoki mashina. Forma, qoidalar va arxiv —
  // DIALOG (ustida ochiladi, URL holati saqlanadi): panelga tiqilganda
  // kichik ekranda xarita ostiga tushib qolardi (foydalanuvchi rad etgan).
  let panel: React.ReactNode;
  if (isLoading) panel = <LoadingState bare />;
  else if (selected) {
    panel = (
      <VehicleDetailPanel
        vehicle={selected}
        now={now}
        history={history.data}
        historyLoading={history.isLoading}
        day={day}
        today={today}
        onDayChange={(d) => setDayPick({ vehicleId: selectedId, day: d })}
        canEdit={canEdit}
        canAssign={canEdit}
        onBack={toList}
        onEdit={() => navigate(`/vehicles/${selected.id}?edit=1`)}
      />
    );
  } else {
    panel = (
      <VehicleListPanel
        vehicles={vehicles}
        now={now}
        filter={filter}
        onSelect={select}
        onShowArchive={() => navigate("/vehicles/archive")}
      />
    );
  }

  let dialog: React.ReactNode = null;
  if (rulesView) dialog = <VehicleRulesDialog onBack={toList} />;
  else if (archiveView)
    dialog = <VehicleArchiveDialog canEdit={canEdit} onBack={toList} />;
  else if (creating || editing) {
    dialog = (
      <VehicleFormDialog
        key={selected?.id ?? "new"}
        vehicle={editing ? selected : null}
        onCancel={() =>
          selected ? navigate(`/vehicles/${selected.id}`) : toList()
        }
        onSaved={(v) => navigate(`/vehicles/${v.id}`, { replace: true })}
        onArchived={() => navigate("/vehicles", { replace: true })}
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("vehicles.title")}
        description={t("vehicles.description")}
        icon={Car}
        action={
          canEdit ? (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/vehicles/settings")}
              >
                <Settings2 className="size-4" />
                {t("vehicles.rules.open")}
              </Button>
              <Button type="button" onClick={() => navigate("/vehicles/new")}>
                <Plus className="size-4" />
                {t("vehicles.add")}
              </Button>
            </div>
          ) : null
        }
      />
      <Tabs
        value={reportView ? "report" : "map"}
        onValueChange={(v) =>
          navigate(v === "report" ? "/vehicles/report" : "/vehicles")
        }
      >
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="map" className={segmentTabsTrigger}>
              <MapIcon className="size-4 shrink-0 opacity-70" />
              {t("vehicles.tabs.map")}
            </TabsTrigger>
            <TabsTrigger value="report" className={segmentTabsTrigger}>
              <BarChart3 className="size-4 shrink-0 opacity-70" />
              {t("vehicles.tabs.report")}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>
      {reportView ? (
        <VehicleReportView
          month={reportMonth}
          onMonthChange={(m) => setParams({ month: m }, { replace: true })}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(
              [
                { f: "all", icon: Car, tone: "default" },
                { f: "moving", icon: Navigation, tone: "green" },
                { f: "parked", icon: CircleParking, tone: "blue" },
                {
                  f: "attention",
                  icon: TriangleAlert,
                  tone: count("attention") > 0 ? "amber" : "default",
                },
              ] as const
            ).map(({ f, icon, tone }) => (
              <MetricCard
                key={f}
                label={t(`vehicles.metric.${f}`)}
                value={isLoading ? "—" : count(f)}
                icon={icon}
                tone={tone}
                sub={
                  f === "all" && noTracker > 0
                    ? t("vehicles.metric.allSubNoTracker", { count: noTracker })
                    : t(`vehicles.metric.${f}Sub`)
                }
                onClick={() => pickFilter(f)}
                className={cn(
                  filter === f && f !== "all" && "ring-2 ring-primary",
                )}
              />
            ))}
          </div>
          <Card className="grid gap-0 overflow-hidden p-0 lg:h-[calc(100dvh-20rem)] lg:min-h-[520px] lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="h-[42vh] lg:h-auto">
              <FleetMap
                vehicles={shown}
                selectedId={selected?.id ?? null}
                route={history.data?.points ?? []}
                routeKey={selected ? `${selected.id}:${day}` : null}
                stops={history.data?.stops}
                events={history.data?.events}
                workshop={live?.company.location ?? null}
                now={now}
                onSelect={select}
              />
            </div>
            <div className="min-h-[420px] border-t border-border/60 lg:min-h-0 lg:border-l lg:border-t-0">
              {panel}
            </div>
          </Card>
        </>
      )}
      {dialog}
    </div>
  );
}
