import { Check, Loader2, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { useFixedByDriver, type MyFault } from "@/modules/dispatch";
import { Head } from "./BrokenVehicleView";

const B = "dispatch.breakdown";

/** Javob: «Sekin tsexga qayting» — mashina yuradi, lekin yangi ish olinmaydi. */
export function ReturningUnsafe({ fault }: { fault: MyFault }) {
  const { t } = useTranslation();
  const fixed = useFixedByDriver();
  return (
    <Card className="space-y-3.5 p-4">
      <Head
        icon={Warehouse}
        tone="amber"
        title={t(`${B}.returnTitle`)}
        hint={t(`${B}.returnHint`)}
      />
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={fixed.isPending}
        onClick={() => fixed.mutate(fault.id)}
      >
        {fixed.isPending ? <Loader2 className="animate-spin" /> : <Check />}
        {t(`${B}.fixed`)}
      </Button>
    </Card>
  );
}
