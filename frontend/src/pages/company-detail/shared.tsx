import type { ReactNode } from "react";
import { Eye } from "lucide-react";
import { formatPhoneOrDash, normalizePhone } from "@/lib/phone";

export function PhoneLink({ value }: { value: string | null | undefined }) {
  const formatted = formatPhoneOrDash(value);
  if (formatted === "—") {
    return <span className="text-muted-foreground">—</span>;
  }
  const tel = normalizePhone(value ?? "");

  return (
    <a
      href={tel ? `tel:${tel}` : undefined}
      className="font-medium transition-colors hover:text-primary"
    >
      {formatted}
    </a>
  );
}

export function ReadOnlyBanner({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-border/50 bg-muted/15 px-3.5 py-3">
      <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400">
        <Eye className="size-3" strokeWidth={1.75} />
      </div>
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        {children}
      </p>
    </div>
  );
}
