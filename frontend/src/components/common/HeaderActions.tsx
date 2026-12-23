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
import { cn } from '@/lib/utils';

/** Sahifa sarlavhasidagi amal: yo havola (`to`), yo tugma (`onClick`). */
export interface HeaderAction {
  label: string;
  /** Telefonda sarlavha yonida turadigan qisqa nom («Yangi»). */
  shortLabel?: string;
  icon: LucideIcon;
  to?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** Yashil emas — sahifaning yagona, lekin ikkinchi darajali amali. */
  outline?: boolean;
  /** Kompyuterda ham «⋯» ichida (kamdan-kam kerak bo'ladigan amal). */
  overflow?: boolean;
}

/**
 * «← Xodimlar» — hamma ichki sahifa va formada BIR XIL: sarlavha USTIDAGI
 * alohida qatorda, qaytadigan joyining nomi bilan (rahbar to'rt variantdan
 * tanladi, 2026-12-20). Bosiladigan joyi 40 px — ilgarigi 20 px li yozuv
 * barmoqqa kichik edi. Sarlavha qatoriga QO'YMA: u yerda «←» ramka bilan ham,
 * ramkasiz ham belgiga yopishib, rahbarga yoqmagan.
 *
 * FONSIZ: `Button` ning kulrang foni sahifa chetidan chiqib, pastdagi kartaga
 * yopishib turardi (rahbar, 2026-12-23: «bachkana»). Sichqoncha kelganda matn
 * to'qlashadi va «←» sal suriladi; bosiladigan joy ko'rinmasdan kattaligicha
 * qoladi, klaviatura halqasi esa faqat yozuvni o'raydi.
 */
export function BackButton({
  to,
  label,
  onClick,
}: {
  to: string;
  label: string;
  onClick?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-label={`${t('common.actions.back')}: ${label}`}
      className="group -ml-2.5 -mt-2 flex h-10 w-fit max-w-full items-center px-2.5 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground active:text-foreground"
    >
      <span className="flex min-w-0 items-center gap-1.5 rounded-sm group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-4 group-focus-visible:ring-offset-background">
        <ArrowLeft
          className="size-4 shrink-0 transition-transform group-hover:-translate-x-0.5 motion-reduce:transform-none"
          aria-hidden
        />
        <span className="truncate">{label}</span>
      </span>
    </Link>
  );
}

/**
 * Ichki sahifa sarlavhasi — ro'yxat sahifasidagining o'zi: kichik yashil belgi
 * va sarlavha. Ustida `BackButton`, ostida izoh. `PageHeader` (`back`),
 * `DetailHeader` va buyurtma sahifasi shu bitta qatorni chizadi.
 */
export function TitleRow({
  icon: Icon,
  media,
  title,
  badges,
}: {
  icon?: LucideIcon;
  /** Kichik rasm (korxona logosi, e'lon surati) — `icon` o'rniga. */
  media?: React.ReactNode;
  title: React.ReactNode;
  badges?: React.ReactNode;
}) {
  return (
    // `py-1.5` + 28 px qator = 40 px: o'ngdagi tugma bilan bir chiziqda.
    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 py-1.5">
      <h1 className="flex min-w-0 items-start gap-2 text-lg font-semibold tracking-tight sm:gap-2.5 sm:text-xl">
        {media ? (
          <span className="block size-7 shrink-0 overflow-hidden rounded-md bg-muted">{media}</span>
        ) : Icon ? (
          <span className="flex h-[1lh] shrink-0 items-center">
            <Icon className="size-5 text-primary sm:size-[22px]" aria-hidden />
          </span>
        ) : null}
        <span className="min-w-0 break-words">{title}</span>
      </h1>
      {badges}
    </div>
  );
}

function ActionButton({ action, outline = action.outline }: { action: HeaderAction; outline?: boolean }) {
  const { icon: Icon, label, shortLabel: short, to, onClick, disabled } = action;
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
    <Button type="button" variant={variant} onClick={onClick} disabled={disabled}>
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
  const open = menu.filter((action) => !action.overflow);
  const hasOverflow = open.length < menu.length;
  return (
    <div className="flex shrink-0 items-center gap-2">
      {open.length ? (
        <div className="hidden items-center gap-2 sm:flex">
          {open.map((action) => (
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
              className={hasOverflow ? undefined : 'sm:hidden'}
              aria-label={t('common.fields.actions')}
            >
              <MoreHorizontal className="size-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            {menu.map(({ label, icon: Icon, to, onClick, disabled, overflow }) =>
              to ? (
                <DropdownMenuItem key={label} asChild className={cn('min-h-11 gap-2.5', !overflow && 'sm:hidden')}>
                  <Link to={to}>
                    <Icon className="size-4 text-muted-foreground" />
                    {label}
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  key={label}
                  onSelect={onClick}
                  disabled={disabled}
                  className={cn('min-h-11 gap-2.5', !overflow && 'sm:hidden')}
                >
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
