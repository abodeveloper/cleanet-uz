import { ChevronDown } from "lucide-react";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { HintTooltip } from "@/components/common/HintTooltip";

/**
 * Ochish / yig'ish — oddiy strelka; hoverda TO'RTBURCHAK tugma (dumaloq
 * hover va ramka foydalanuvchi tomonidan rad etilgan). Butun karta bosiladi, strelka ishora va
 * klaviatura uchun. Reysda surish (↑/↓) karta yuzida emas — chapdagi ⠿
 * bilan sudrash va ochiq kartaning amallar qatorida.
 */
export function ExpandToggle({
  expanded,
  onClick,
}: {
  expanded: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const label = t(
    expanded ? "tasks.driver.collapseStop" : "tasks.driver.expandStop",
  );
  return (
    <HintTooltip label={label}>
      <button
        type="button"
        onClick={onClick}
        aria-expanded={expanded}
        aria-label={label}
        // Odatda oddiy strelka, hoverda — to'rtburchak tugma (dumaloq emas).
        // Faqat VERTIKAL manfiy chekka: gorizontal `-m` hover kvadratini
        // kartaning ichki chizig'idan 6px o'ngga chiqarib, tepadagi banner
        // bilan bir chiziqda turmasdi.
        className="-my-1.5 flex size-8 max-sm:size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground dark:hover:bg-white/10"
      >
        <ChevronDown
          className={cn(
            "size-5 transition-transform duration-200",
            expanded && "rotate-180",
          )}
        />
      </button>
    </HintTooltip>
  );
}
