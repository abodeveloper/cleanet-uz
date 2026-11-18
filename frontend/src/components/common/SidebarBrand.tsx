import { Link } from 'react-router-dom';
import type { AuthUser } from '@/stores/auth-store';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { PlatformLogo } from './PlatformLogo';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface SidebarBrandProps {
  collapsed?: boolean;
  user?: AuthUser | null;
  className?: string;
}

/** Sidebar yuqori qismi — faqat Cleanet mahsulot brendi (nom + shior).
 *  Balandlik ota `TOPBAR_ROW` dan — asosiy header bilan bir chiziqda. */
export function SidebarBrand({ collapsed, user, className }: SidebarBrandProps) {
  const { t } = useTranslation();
  const isSuperAdmin = user?.role === 'super_admin';
  const name = t('common.brand.shortName');
  const subtitle = t('common.brand.tagline');

  // `flex-1` — flex qatorda `w-full` yetmay qisqarib qolmasin.
  // Hover foni yo‘q: u logo atrofida siqilgan chip yasab qo‘yardi.
  const shellClass = cn(
    'flex min-w-0 flex-1 items-center outline-none transition-opacity',
    collapsed ? 'justify-center' : 'gap-3',
    !isSuperAdmin && 'hover:opacity-80 focus-visible:opacity-80',
    className,
  );

  const body = (
    <>
      <PlatformLogo className="size-10 shrink-0" variant="bare" />
      {!collapsed && (
        <div className="min-w-0 flex-1">
          <p className="truncate font-brand text-base font-extrabold leading-tight tracking-tighter text-sidebar-foreground">
            {name}
          </p>
          <p className="truncate text-[11px] leading-snug text-sidebar-foreground/45">
            {subtitle}
          </p>
        </div>
      )}
    </>
  );

  // Tenant uchun — platforma haqida sahifaga.
  if (!isSuperAdmin) {
    const link = (
      <Link to="/platform" className={shellClass}>
        {body}
      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right" sideOffset={8} className="max-w-[200px]">
            <p className="font-semibold">{name}</p>
            <p className="text-xs text-background/80">{subtitle}</p>
            <p className="mt-1 text-[10px] text-background/60">
              {t('platformAbout.openHint')}
            </p>
          </TooltipContent>
        </Tooltip>
      );
    }

    return link;
  }

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={shellClass}>{body}</div>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8} className="max-w-[200px]">
          <p className="font-semibold">{name}</p>
          <p className="text-xs text-background/80">{subtitle}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return <div className={shellClass}>{body}</div>;
}
