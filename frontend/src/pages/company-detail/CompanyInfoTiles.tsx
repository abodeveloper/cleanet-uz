import {
  CalendarDays,
  Headset,
  MapPin,
  Phone,
  Star,
  type LucideIcon,
} from "lucide-react";
import { useFormatDate, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import type { CompanySubscription } from "@/modules/subscription";
import { PhoneLink } from "./shared";

type Tile = {
  key: string;
  icon: LucideIcon;
  tone: string;
  label: string;
  value: React.ReactNode;
};

/**
 * Sarlavha ostidagi korxona ma'lumotlari — har biri o'z kartochkasida:
 * rangli ikonka, kichik nom, qiymat. Ilgari bir qatorga tizilgan edi
 * (2026-12-05, egasi: «ketma-ket joylashgan, hammasi bir xil oq va qora») —
 * qaysi raqam korxona telefoni, qaysi biri mijozlar liniyasi ekanini
 * faqat kichik ikonkadan bilish kerak edi.
 * Rang turini ajratadi (tarif, aloqa, joy, sana), holat emas.
 */
export function CompanyInfoTiles({
  data,
  planName,
}: {
  data: CompanySubscription;
  planName: string | null;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const L = "companies.detail.info";

  const tiles: Tile[] = [
    {
      key: "plan",
      icon: Star,
      tone: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
      label: t("companies.detail.summary.plan"),
      value: planName ?? <span className="text-muted-foreground">—</span>,
    },
    {
      key: "phone",
      icon: Phone,
      tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
      label: t(`${L}.phone`),
      value: <PhoneLink value={data.phone} />,
    },
    {
      key: "customerPhone",
      icon: Headset,
      tone: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
      label: t(`${L}.customerPhone`),
      value: <PhoneLink value={data.customerPhone} />,
    },
    {
      key: "registered",
      icon: CalendarDays,
      tone: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
      label: t(`${L}.registered`),
      value: formatDate(data.createdAt),
    },
    {
      key: "address",
      icon: MapPin,
      tone: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
      label: t(`${L}.address`),
      value: data.address?.trim() || (
        <span className="text-muted-foreground">—</span>
      ),
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 min-[85rem]:grid-cols-[repeat(4,auto)_minmax(0,1fr)]">
      {/* Qisqa qiymatlar o'z eniga qarab (telefon kesilmaydi), manzil — qolgan joyda. */}
      {tiles.map((tile) => (
        <div
          key={tile.key}
          className={cn(
            "flex min-w-0 items-center gap-3 rounded-2xl bg-card p-3.5 pr-5 shadow-[var(--shadow-card)] ring-1 ring-border/60",
            tile.key === "address" && "sm:col-span-2 lg:col-span-2 min-[85rem]:col-span-1",
          )}
        >
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl",
              tile.tone,
            )}
          >
            <tile.icon className="size-[1.125rem]" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{tile.label}</p>
            <p
              className={cn(
                "text-sm font-semibold tabular-nums",
                tile.key === "address" ? "line-clamp-2" : "whitespace-nowrap",
              )}
              title={typeof tile.value === "string" ? tile.value : undefined}
            >
              {tile.value}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
