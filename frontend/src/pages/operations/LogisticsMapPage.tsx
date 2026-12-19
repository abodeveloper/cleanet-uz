import { ListChecks, Map as MapIcon } from "lucide-react";
import { PageHeader } from "@/components/common";
import { DriversMap } from "@/components/operations/DriversMap";
import { useTranslation } from "@/i18n";

/**
 * «Logistika — Xarita»: o'sha haydovchilar va buyurtmalar JOY bo'yicha.
 * Ilgari «Bugun» sahifasining ikkinchi tabi edi; endi menyuda alohida
 * band (`/operations/logistics/map`), «Bugun» ga bitta tugma bilan qaytadi.
 */
export function LogisticsMapPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("operations.logistics.mapTitle")}
        icon={MapIcon}
        description={t("driverTracking.description")}
        primary={{ label: t("operations.logistics.desk.openToday"), shortLabel: undefined, icon: ListChecks, to: "/operations/logistics", outline: true }}
      />
      <DriversMap />
    </div>
  );
}
