import { Link } from "react-router-dom";
import { Workflow } from "lucide-react";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { useDispatchSettings } from "@/modules/dispatch";
import { useAuthStore } from "@/stores/auth-store";
import { D } from "./logistics-hooks";

/**
 * Taqsimlash usuli — dispetcher tizim hozir o'zi buyurtma beryaptimi yoki
 * yo'qmi bilsin. Rahbarga sozlamaga havola (usulni faqat u o'zgartiradi).
 */
export function DispatchModeChip() {
  const { t } = useTranslation();
  const isAdmin = useAuthStore((s) => s.user?.role) === "company_admin";
  const { data } = useDispatchSettings();
  if (!data) return null;
  const text =
    data.mode === "auto"
      ? t(`${D}.mode.auto`, { from: data.from, to: data.to })
      : t(`${D}.mode.other`, { mode: t(`dispatch.settings.mode.${data.mode}`) });
  const body = (
    <>
      <Workflow className="size-3.5" />
      {text}
    </>
  );
  const cls =
    "inline-flex h-10 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-muted-foreground dark:border-white/15";
  return isAdmin ? (
    <Link
      to="/settings?tab=rules-logistics"
      className={cn(cls, "hover:bg-muted/50 hover:text-foreground")}
      title={t(`${D}.mode.change`)}
    >
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}
