import type { AuthUser } from '@/stores/auth-store';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { CompanyLogo } from './CompanyLogo';
import { PlatformLogo } from './PlatformLogo';

interface SidebarBrandProps {
  collapsed?: boolean;
  user?: AuthUser | null;
  className?: string;
}

/** Sidebar yuqori qismi — korxona yoki (super admin uchun) platforma brendi */
export function SidebarBrand({ collapsed, user, className }: SidebarBrandProps) {
  const { t } = useTranslation();
  const isSuperAdmin = user?.role === 'super_admin';
  const companyName = user?.companyName ?? t('common.brand.shortName');

  if (isSuperAdmin) {
    if (collapsed) {
      return (
        <div className={cn('flex justify-center', className)}>
          <PlatformLogo className="size-10" iconClassName="size-5" />
        </div>
      );
    }

    return (
      <div className={cn('flex min-w-0 items-center gap-3', className)}>
        <PlatformLogo className="size-10" iconClassName="size-5" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-sidebar-foreground">
            {t('common.brand.shortName')}
          </p>
          <p className="truncate text-[11px] text-sidebar-foreground/45">
            {t('common.brand.platform')}
          </p>
        </div>
      </div>
    );
  }

  if (collapsed) {
    return (
      <div className={cn('flex justify-center', className)}>
        <CompanyLogo
          logoUrl={user?.companyLogoUrl}
          name={companyName}
          alt={companyName}
          className="size-10"
          imageClassName="p-1"
        />
      </div>
    );
  }

  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <CompanyLogo
        logoUrl={user?.companyLogoUrl}
        name={companyName}
        alt={companyName}
        className="size-10"
        imageClassName="p-1"
      />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold tracking-tight text-sidebar-foreground">
          {companyName}
        </p>
      </div>
    </div>
  );
}
