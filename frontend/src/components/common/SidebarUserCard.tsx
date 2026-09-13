import { LogOut } from "lucide-react";
import type { AuthUser } from "@/stores/auth-store";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CompanyLogo } from "./CompanyLogo";
import { UserAvatar } from "./UserAvatar";

interface SidebarUserCardProps {
  user: AuthUser | null | undefined;
  collapsed?: boolean;
  onLogout: () => void;
}

/** Sidebar pastidagi xodim + korxona konteksti. */
export function SidebarUserCard({
  user,
  collapsed,
  onLogout,
}: SidebarUserCardProps) {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const roleLabel = user ? (roles[user.role] ?? user.role) : "";
  const showCompany = !!user?.companyName && user.role !== "super_admin";

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="flex justify-center">
              <UserAvatar
                avatarUrl={user?.avatarUrl}
                fullName={user?.fullName ?? ""}
                className="size-9"
                fallbackClassName="bg-primary/15 text-xs font-semibold text-primary"
              />
            </div>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8} className="max-w-50">
            <p className="font-semibold">{user?.fullName}</p>
            {showCompany && (
              <p className="text-xs text-background/80">{user?.companyName}</p>
            )}
            <p className="text-xs text-background/60">{roleLabel}</p>
          </TooltipContent>
        </Tooltip>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-sidebar-foreground/45 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          onClick={onLogout}
          title={t("common.logout")}
        >
          <LogOut className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="rounded-xl bg-sidebar-accent/80 p-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar
            avatarUrl={user?.avatarUrl}
            fullName={user?.fullName ?? ""}
            className="size-9 shrink-0"
            fallbackClassName="bg-background text-xs font-semibold text-sidebar-foreground"
          />
          <div className="min-w-0 flex-1 overflow-hidden">
            <p
              className="truncate text-sm font-semibold leading-tight text-sidebar-foreground"
              title={user?.fullName ?? undefined}
            >
              {user?.fullName}
            </p>
            <p className="mt-0.5 truncate text-[11px] leading-tight text-sidebar-foreground/45">
              {roleLabel}
            </p>
          </div>
        </div>

        {showCompany && (
          <div className="mt-2.5 flex min-w-0 items-center gap-2.5 border-t border-divider/70 pt-2.5">
            <CompanyLogo
              logoUrl={user?.companyLogoUrl}
              name={user?.companyName ?? ""}
              alt={user?.companyName ?? ""}
              className="size-8 shrink-0 rounded-md bg-background"
              imageClassName="p-1"
              fallbackClassName="bg-background text-xs font-bold text-sidebar-foreground/50"
            />
            <p
              className="min-w-0 flex-1 truncate text-xs font-medium text-sidebar-foreground/60"
              title={user?.companyName ?? undefined}
            >
              {user?.companyName}
            </p>
          </div>
        )}
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-full justify-start gap-2 px-2.5 text-sidebar-foreground/45 hover:bg-sidebar-accent hover:text-sidebar-foreground"
        onClick={onLogout}
      >
        <LogOut className="size-3.5 shrink-0" />
        <span className="truncate">{t("common.logout")}</span>
      </Button>
    </div>
  );
}
