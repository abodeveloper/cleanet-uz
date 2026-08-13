import { Factory, LayoutGrid, MapPin } from "lucide-react";
import {
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

/** Hisobot kanali: umumiy | sex | joyida */
export type ChannelScope = "all" | "workshop" | "on_site";

/** API `fulfillmentMode` ga moslash. */
export function channelScopeToFulfillmentMode(
  scope: ChannelScope,
): "" | "workshop" | "on_site" {
  return scope === "all" ? "" : scope;
}

interface ChannelScopeTabsProps {
  value: ChannelScope;
  onChange: (value: ChannelScope) => void;
  className?: string;
  /** Tab ostidagi qisqa izoh */
  showHint?: boolean;
}

const SCOPES: {
  id: ChannelScope;
  icon: typeof LayoutGrid;
  labelKey: string;
}[] = [
  {
    id: "all",
    icon: LayoutGrid,
    labelKey: "reports.channelScope.all",
  },
  {
    id: "workshop",
    icon: Factory,
    labelKey: "reports.channelScope.workshop",
  },
  {
    id: "on_site",
    icon: MapPin,
    labelKey: "reports.channelScope.on_site",
  },
];

/**
 * Operatsion hisobotlar: Umumiy | Sex | Joyida.
 * Filtr emas — har tab o‘z widget to‘plamiga ega.
 */
export function ChannelScopeTabs({
  value,
  onChange,
  className,
  showHint = true,
}: ChannelScopeTabsProps) {
  const { t } = useTranslation();
  const hintKey =
    value === "workshop"
      ? "reports.channelScope.hintWorkshop"
      : value === "on_site"
        ? "reports.channelScope.hintOnSite"
        : "reports.channelScope.hintAll";

  return (
    <div className={cn("space-y-2", className)}>
      <div className={segmentTabsShell}>
        <Tabs value={value} onValueChange={(v) => onChange(v as ChannelScope)}>
          <TabsList className={segmentTabsList}>
            {SCOPES.map(({ id, icon: Icon, labelKey }) => (
              <TabsTrigger key={id} value={id} className={segmentTabsTrigger}>
                <Icon className="size-3.5 shrink-0 opacity-80" aria-hidden />
                {t(labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      {showHint ? (
        <p className="text-xs text-muted-foreground">{t(hintKey)}</p>
      ) : null}
    </div>
  );
}
