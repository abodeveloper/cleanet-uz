import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SubscriptionPayMethodId = "click" | "payme";

type PayMethodOption = {
  id: SubscriptionPayMethodId;
  logo: ReactNode;
  label: string;
  available: boolean;
  soonLabel?: string;
};

/**
 * Obuna to‘lovi — usullar tanlovi (Click / Payme…).
 * Boshqa saytlardagi checkout kabi: logo + tanlangan holat.
 */
export function SubscriptionPayMethodPicker({
  methods,
  value,
  onChange,
  groupLabel,
  hideGroupLabel = false,
}: {
  methods: PayMethodOption[];
  value: SubscriptionPayMethodId;
  onChange: (id: SubscriptionPayMethodId) => void;
  groupLabel: string;
  hideGroupLabel?: boolean;
}) {
  return (
    <div className="space-y-3">
      {!hideGroupLabel ? (
        <p className="text-sm font-medium text-foreground">{groupLabel}</p>
      ) : null}
      <div
        role="radiogroup"
        aria-label={groupLabel}
        className="grid gap-3 sm:grid-cols-2"
      >
        {methods.map((method) => {
          const selected = value === method.id;
          const disabled = !method.available;
          return (
            <button
              key={method.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={method.label}
              aria-disabled={disabled}
              disabled={disabled}
              onClick={() => {
                if (!disabled) onChange(method.id);
              }}
              className={cn(
                "relative flex min-h-18 items-center gap-3 rounded-xl border-2 bg-card px-4 py-3.5 text-left transition-all",
                disabled &&
                  "cursor-not-allowed border-border/60 bg-muted/30 opacity-70",
                !disabled &&
                  !selected &&
                  "border-border hover:border-primary/40 hover:bg-muted/30",
                !disabled &&
                  selected &&
                  "border-primary bg-primary/5 shadow-[0_0_0_1px] shadow-primary/20",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <span className="flex items-center">{method.logo}</span>
                {disabled && method.soonLabel ? (
                  <span className="text-xs text-muted-foreground">
                    {method.soonLabel}
                  </span>
                ) : null}
              </span>
              {!disabled && selected ? (
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                </span>
              ) : (
                <span
                  className={cn(
                    "size-6 shrink-0 rounded-full border-2",
                    disabled
                      ? "border-border/50"
                      : "border-muted-foreground/30",
                  )}
                  aria-hidden
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
