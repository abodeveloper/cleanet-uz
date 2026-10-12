import { Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInDialog } from '@/components/ui/dialog';

type InfoCalloutTone = 'info' | 'warning' | 'primary';

const TONE: Record<
  InfoCalloutTone,
  {
    shell: string;
    iconWrap: string;
    text: string;
    title: string;
    Icon: LucideIcon;
  }
> = {
  info: {
    shell: 'border-border bg-card shadow-[var(--shadow-card)]',
    iconWrap: 'bg-primary/10 text-primary ring-1 ring-primary/15',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    Icon: Info,
  },
  warning: {
    shell: 'border-amber-500/30 bg-amber-500/10',
    iconWrap:
      'bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-400',
    text: 'text-amber-800 dark:text-amber-200/90',
    title: 'text-amber-950 dark:text-amber-100',
    Icon: TriangleAlert,
  },
  primary: {
    shell: 'border-primary/20 bg-primary/5',
    iconWrap: 'bg-primary/10 text-primary ring-1 ring-primary/20',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    Icon: Info,
  },
};

/**
 * Sozlamalar va forma ichidagi qisqa izoh / ogohlantirish.
 * Ikonka chipli — `SectionHeader` bilan bir xil tilda.
 *
 * OYNA ICHIDA o'zi IXCHAM (`useInDialog`): kichik ikonka, kichik shrift,
 * soyasiz. Sahifadagi o'lcham oyna ichida kattalik qilar va yonidagi
 * tanlov kartalari bilan diqqat uchun kurashardi (foydalanuvchi
 * ko'rsatgan). `size` bilan majburan tanlash mumkin.
 */
export function InfoCallout({
  tone = 'info',
  icon,
  title,
  children,
  className,
  size,
  compact: compactProp,
}: {
  tone?: InfoCalloutTone;
  icon?: LucideIcon;
  title?: string;
  children: React.ReactNode;
  className?: string;
  size?: 'default' | 'sm';
  /**
   * Bir qatorli matn, lekin ichida havola bor (oddiy satr emas) — baribir
   * ixcham chizilsin: ikonka markazda, matn odatiy o'lchamda. Aks holda
   * havolali qisqa ogohlantirish ikonkasi tepaga, matni mayda bo'lib qolardi.
   */
  compact?: boolean;
}) {
  const inDialog = useInDialog();
  const sm = (size ?? (inDialog ? 'sm' : 'default')) === 'sm';
  const v = TONE[tone];
  const Icon = icon ?? v.Icon;
  // Sarlavhasiz qisqa matn — ikonka matn bilan vertikal markazda
  // (chap chetdan chiqadi, gorizontal markazlanmaydi).
  const compact =
    compactProp ??
    (!title && (typeof children === 'string' || typeof children === 'number'));

  return (
    <div
      role="note"
      className={cn(
        'flex rounded-xl border',
        sm ? 'gap-2.5 px-3 py-2.5' : 'gap-3 px-3.5 py-3.5',
        compact ? 'items-center' : 'items-start',
        v.shell,
        // Oynada karta soyasi yo'q — u yerda hamma narsa tekis panel.
        sm && tone === 'info' && 'border-border/60 bg-muted/30 shadow-none dark:bg-white/4',
        className,
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center justify-center',
          sm ? 'size-6 rounded-md' : 'size-8 rounded-lg',
          !compact && (sm ? 'mt-px' : 'mt-0.5'),
          v.iconWrap,
        )}
        aria-hidden
      >
        <Icon className={sm ? 'size-3.5' : 'size-4'} strokeWidth={1.75} />
      </span>
      <div
        className={cn(
          'min-w-0 flex-1 space-y-1.5 text-xs leading-relaxed',
          compact && !sm && 'text-sm',
          v.text,
        )}
      >
        {title ? (
          <p className={cn(sm ? 'text-xs' : 'text-sm', 'font-medium leading-snug', v.title)}>
            {title}
          </p>
        ) : null}
        {typeof children === 'string' || typeof children === 'number' ? (
          <p>{children}</p>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
