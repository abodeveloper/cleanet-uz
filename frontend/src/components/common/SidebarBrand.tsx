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

/** Shundan uzun nom telefonda ikki qatorga sig'maydi. */
const LONG_NAME = 24;

interface SidebarBrandProps {
  collapsed?: boolean;
  user?: AuthUser | null;
  className?: string;
  /**
   * Telefon sarlavhasi: «Cleanet» yozuvi o'rnida korxona nomining o'zi, ikki-uch
   * qatorda. Yonida to'rtta tugma turadi — ikki yozuvga joy yetmay, uzun nom
   * «Tosh Pr…» bo'lib qolardi (rahbar, 2026-12-23). To'liq nomi «Menyu»da.
   */
  compact?: boolean;
}

/** Sidebar yuqori qismi — Cleanet brendi va ostida KORXONA nomi, ikki
 *  qatorgacha. Korxona logosi bu yerda YO'Q: 16px da nimaligi bilinmaydi, nomdan
 *  joy olib uni kesardi va Cleanet belgisi yonida ikkinchi logo bo'lib qolardi
 *  (rahbar, 2026-12-19).
 *  Shior o'rnida: uni har kuni o'qish shart emas, pastdagi profil kartasi esa
 *  headerdagini takrorlab menyu joyini olardi (rahbar, 2026-12-18).
 *  Balandlik ota `TOPBAR_ROW` dan — asosiy header bilan bir chiziqda. */
export function SidebarBrand({ collapsed, user, className, compact }: SidebarBrandProps) {
  const { t } = useTranslation();
  const isSuperAdmin = user?.role === 'super_admin';
  const name = t('common.brand.shortName');
  const companyName = isSuperAdmin ? undefined : user?.companyName;
  const subtitle = companyName || t('common.brand.tagline');

  // `flex-1` — flex qatorda `w-full` yetmay qisqarib qolmasin.
  // Hover foni yo‘q: u logo atrofida siqilgan chip yasab qo‘yardi.
  const shellClass = cn(
    'flex min-w-0 flex-1 items-center outline-none transition-opacity',
    collapsed ? 'justify-center' : compact ? 'gap-2' : 'gap-3',
    'hover:opacity-80 focus-visible:opacity-80',
    className,
  );

  if (compact && companyName) {
    return (
      <Link to="/" className={shellClass} title={companyName}>
        <PlatformLogo className="size-8 shrink-0" variant="bare" />
        <span
          className={cn(
            'min-w-0 break-words font-semibold leading-tight text-sidebar-foreground',
            // Uzun nom maydaroq, lekin uch qatorda to'liq sig'adi.
            companyName.length > LONG_NAME ? 'line-clamp-3 text-xs' : 'line-clamp-2 text-[13px]',
          )}
        >
          {companyName}
        </span>
      </Link>
    );
  }

  const body = (
    <>
      <PlatformLogo className="size-10 shrink-0" variant="bare" />
      {!collapsed && (
        <div className="min-w-0 flex-1">
          <p className="truncate font-brand text-base font-extrabold leading-tight tracking-tighter text-sidebar-foreground">
            {name}
          </p>
          <p
            className="mt-0.5 line-clamp-2 text-xs leading-tight text-sidebar-foreground/65"
            title={subtitle}
          >
            {subtitle}
          </p>
        </div>
      )}
    </>
  );

  // Logo hamma rolda bosh sahifaga olib boradi — odatdagi kutilgan xatti-harakat.
  const link = (
    <Link to="/" className={shellClass}>
      {body}
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8} className="max-w-[200px]">
        <p className="font-semibold">{name}</p>
        <p className="text-xs text-background/80">{subtitle}</p>
      </TooltipContent>
    </Tooltip>
  );
}
