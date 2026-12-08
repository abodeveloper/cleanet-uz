import {
  ClipboardList,
  Package,
  MapPinned,
  Users,
  Droplets,
  Split,
} from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/common";
import { IncentiveStrip } from "@/components/incentives/IncentiveStrip";
import { StatusGlossaryDialog } from "@/components/orders/StatusGlossaryDialog";
import { Button } from "@/components/ui/button";
import { useListFilters } from "@/hooks/useListFilters";
import { useTranslation } from "@/i18n";
import { canAccessOperationsBoards } from "@/lib/role-access";
import { useWorkshopLocationCounts } from "@/modules/orders";
import { OperationsWorkshopPage } from "@/pages/operations/OperationsWorkshopPage";
import { useAuthStore } from "@/stores/auth-store";
import type { WorkshopDepartment } from "./workshop/department";
import { WorkshopLocationsPanel } from "./workshop/WorkshopLocationsPanel";
import {
  PackagerQueuePanel,
  WasherQueuePanel,
} from "./workshop/WorkshopQueuePanels";

const DEPT_ICON = {
  wash: Droplets,
  pack: Package,
} as const;

type Surface = "board" | "work" | "locations";

/**
 * SEX BO‘LIMI — yuvish yoki qadoqlash.
 *
 * Ofis (admin/operator/menejer): sirt — JAMOA doskasi (kim nima
 * qilyapti). Joylar — sarlavha tugmasi. Menejer sexda ISHLAMAYDI, faqat
 * nazorat qiladi — o'zi uchun «Ishlar» navbati yo'q (foydalanuvchi qarori).
 *
 * Field (yuvuvchi/qadoqlovchi): odatiy — ish navbati; joylar — tugma.
 */
export function WorkshopLocationsPage({
  department,
}: {
  department: WorkshopDepartment;
}) {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const officeBoard = canAccessOperationsBoards(role);
  const DeptIcon = DEPT_ICON[department];

  const filters = useListFilters({ view: "" }, 300, undefined, {
    persistSearchInUrl: true,
  });
  const rawView = filters.filters.view;
  const surface: Surface =
    rawView === "locations"
      ? "locations"
      : rawView === "work" && !officeBoard
        ? "work"
        : officeBoard
          ? "board"
          : "work";

  const { data: locationCounts } = useWorkshopLocationCounts();
  const locationsTotal =
    department === "wash"
      ? (locationCounts?.drying ?? 0) + (locationCounts?.intake ?? 0)
      : (locationCounts?.packagingRack ?? 0);

  const setSurface = (next: Surface) => {
    if (next === "locations") {
      filters.setFilter("view", "locations");
      return;
    }
    // Ofisda bo‘sh URL = doska; fieldda bo‘sh = ishlar.
    filters.setFilter("view", "");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(`tasks.workshopLocations.title.${department}`)}
        description={t(`tasks.workshopLocations.departmentHint.${department}`)}
        icon={DeptIcon}
        action={
          <>
            {officeBoard && surface !== "board" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSurface("board")}
              >
                <Users className="size-4 shrink-0" aria-hidden />
                {t("tasks.workshopLocations.view.board")}
              </Button>
            ) : null}
            {!officeBoard && surface === "locations" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSurface("work")}
              >
                <ClipboardList className="size-4 shrink-0" aria-hidden />
                {t("tasks.workshopLocations.view.work")}
              </Button>
            ) : null}
            {surface !== "locations" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSurface("locations")}
              >
                <MapPinned className="size-4 shrink-0" aria-hidden />
                {t(`tasks.workshopLocations.view.stock.${department}`)}
                {locationCounts != null ? (
                  <span className="rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums text-muted-foreground">
                    {locationsTotal}
                  </span>
                ) : null}
              </Button>
            ) : null}
            {role === "company_admin" ? (
              <Button asChild variant="outline">
                <Link to="/workshop/lines">
                  <Split className="size-4 shrink-0" aria-hidden />
                  {t("washLines.open")}
                </Link>
              </Button>
            ) : null}
            <StatusGlossaryDialog
              variant={department === "wash" ? "washer" : "packager"}
            />
          </>
        }
      />

      {/* Rag'bat — ixcham LENTA (har reja bitta qator): bu xodimning asosiy
          ish joyi, to'liq kartalar navbatni ekrandan surib yuborardi.
          Bo'limga mos: yuvishda — yuvilgan m², qadoqlashda — qadoqlangan. */}
      {department === "wash" ? (
        <IncentiveStrip metrics={["washed_area"]} />
      ) : department === "pack" ? (
        <IncentiveStrip metrics={["packed_area"]} />
      ) : null}

      {surface === "locations" ? (
        <WorkshopLocationsPanel department={department} />
      ) : surface === "board" ? (
        <OperationsWorkshopPage department={department} embedded />
      ) : department === "wash" ? (
        <WasherQueuePanel />
      ) : (
        <PackagerQueuePanel />
      )}
    </div>
  );
}
