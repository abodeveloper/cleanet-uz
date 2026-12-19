import type { LucideIcon } from 'lucide-react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/i18n';

/** Sahifa sarlavhasidagi amal: yo havola (`to`), yo tugma (`onClick`). */
export interface HeaderAction {
  label: string;
  /** Telefonda sarlavha yonida turadigan qisqa nom («Yangi»). */
  shortLabel?: string;
  icon: LucideIcon;
  to?: string;
  onClick?: () => void;
}

/**
 * «Orqaga» — hamma ichki sahifa va formada BIR XIL: sarlavhaning chap tomonida,
 * 40 px (rahbar, 2026-12-20). Sarlavha ustidagi 20 px li yozuv barmoqqa kichik
 * edi, formalarda esa butun enli tugma bo'lib turardi.
 */
export function BackButton({ to, label }: { to: string; label: string }) {
  const { t } = useTranslation();
  return (
    <Button asChild variant="outline" size="icon" className="shrink-0">
      <Link to={to} aria-label={`${t('common.actions.back')}: ${label}`} title={label}>
        <ArrowLeft className="size-5" />
      </Link>
    </Button>
  );
}

function ActionButton({ action, outline }: { action: HeaderAction; outline?: boolean }) {
  const { icon: Icon, label, shortLabel, to, onClick } = action;
  const short = shortLabel && !outline ? shortLabel : undefined;
  const body = (
    <>
      <Icon className="size-4" />
      {short ? (
        <>
          <span className="sm:hidden" aria-hidden>
            {short}
          </span>
          <span className="max-sm:sr-only">{label}</span>
        </>
      ) : (
        label
      )}
    </>
  );
  const variant = outline ? 'outline' : 'default';
  return to ? (
    <Button asChild variant={variant}>
      <Link to={to}>{body}</Link>
    </Button>
  ) : (
    <Button type="button" variant={variant} onClick={onClick}>
      {body}
    </Button>
  );
}

/**
 * Telefonda: bitta asosiy tugma + «⋯». Kompyuterda joy bor — hammasi ochiq.
 */
export function HeaderActions({
  primary,
  menu = [],
}: {
  primary?: HeaderAction | null;
  menu?: HeaderAction[];
}) {
  const { t } = useTranslation();
  if (!primary && !menu.length) return null;
  return (
    <div className="flex shrink-0 items-center gap-2">
      {menu.length ? (
        <div className="hidden items-center gap-2 sm:flex">
          {menu.map((action) => (
            <ActionButton key={action.label} action={action} outline />
          ))}
        </div>
      ) : null}
      {primary ? <ActionButton action={primary} /> : null}
      {menu.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="sm:hidden"
              aria-label={t('common.fields.actions')}
            >
              <MoreHorizontal className="size-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            {menu.map(({ label, icon: Icon, to, onClick }) =>
              to ? (
                <DropdownMenuItem key={label} asChild className="min-h-11 gap-2.5">
                  <Link to={to}>
                    <Icon className="size-4 text-muted-foreground" />
                    {label}
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem key={label} onSelect={onClick} className="min-h-11 gap-2.5">
                  <Icon className="size-4 text-muted-foreground" />
                  {label}
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}
