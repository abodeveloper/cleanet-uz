import { ArrowRight, ChevronRight, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Boshqa sahifada o'zgartiriladigan ma'lumotning qisqa ko'rinishi va havolasi.
 * Butun qator — bitta havola: telefonda yonidagi tugma qiymatni uch qatorga
 * siqib qo'yardi, u yerda faqat strelka qoladi.
 */
export function SettingsLinkRow({
  icon: Icon,
  label,
  value,
  to,
  action,
  warn = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  to: string;
  /** Qaysi sahifaga olib boradi — kompyuterda tugma yozuvi. */
  action: string;
  warn?: boolean;
}) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-md py-3 outline-none first:pt-0 last:pb-0 focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <Icon className="mt-0.5 size-[18px] shrink-0 self-start text-muted-foreground" />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-medium">{label}</span>
        <span
          className={cn(
            'block break-words',
            warn ? 'text-amber-800 dark:text-amber-400' : 'text-muted-foreground',
          )}
        >
          {value}
        </span>
      </span>
      <span
        className={cn(
          buttonVariants({ variant: 'outline', size: 'sm' }),
          'shrink-0 group-hover:bg-muted max-sm:hidden',
        )}
      >
        {action}
        <ArrowRight className="size-4" />
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground sm:hidden" />
    </Link>
  );
}
