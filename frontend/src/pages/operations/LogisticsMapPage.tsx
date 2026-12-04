import { Link } from "react-router-dom";
import { ListChecks, Map as MapIcon } from "lucide-react";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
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
        action={
          <Button asChild variant="outline">
            <Link to="/operations/logistics">
              <ListChecks className="size-4" />
              {t("operations.logistics.desk.openToday")}
            </Link>
          </Button>
        }
      />
      <DriversMap />
    </div>
  );
}
