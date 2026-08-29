import type { LucideIcon } from "lucide-react";
import {
  Building2,
  ClipboardList,
  MapPin,
  Package,
  Sun,
  Truck,
  Wallet,
  WashingMachine,
} from "lucide-react";
import type { SummaryTone } from "@/pages/finance/FinanceSummaryCard";

/** Korxona kartochkasi — MetricCard bilan bir xil rang palitrasi, kichikroq ikonlar. */
export const profileToneClasses: Record<SummaryTone, string> = {
  green:
    "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400",
  amber: "bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400",
  red: "bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400",
  blue: "bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400",
  violet:
    "bg-violet-100 text-violet-600 dark:bg-violet-950/40 dark:text-violet-400",
  teal: "bg-primary/10 text-primary",
  default: "bg-muted text-muted-foreground",
};

export const ROLE_ICONS: Record<string, LucideIcon> = {
  company_admin: Building2,
  operator: ClipboardList,
  cashier: Wallet,
  driver: Truck,
  washer: WashingMachine,
  packager: Package,
  on_site_washer: MapPin,
};

export const ROLE_TONES: Record<string, SummaryTone> = {
  company_admin: "violet",
  operator: "blue",
  cashier: "green",
  driver: "amber",
  washer: "teal",
  packager: "blue",
  on_site_washer: "amber",
};

export const FIELD_ICONS: Record<string, LucideIcon> = {
  intake_location: MapPin,
  drying_location: Sun,
  packaging_rack: Package,
  warehouse_location: Building2,
};

export const FIELD_MODE_TONE: Record<string, SummaryTone> = {
  off: "default",
  optional: "amber",
  required: "green",
};
