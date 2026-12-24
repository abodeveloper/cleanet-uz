import type { ReactNode } from 'react';
import { Ellipsis, type LucideIcon } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export type RowAction = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
};

/**
 * Suhbat va eslatma qatori — ikkala tabda bir xil: bosiladigan mazmun va
 * DOIM ko'rinadigan «⋯». Amallar ilgari kompyuterda faqat sichqoncha ustiga
 * borganda chiqardi — o'chirish borligi bilinmasdi (egasi, 2026-12-24).
 */
export function AssistantListRow({
  children,
  active,
  inSidebar,
  menuLabel,
  actions,
  onOpen,
}: {
  children: ReactNode;
  active?: boolean;
  inSidebar: boolean;
  menuLabel: string;
  actions: RowAction[];
  /** Bosilganda; yo'q bo'lsa — qator bosilmaydi. */
  onOpen?: () => void;
}) {
  const body = 'flex min-w-0 flex-1 items-start gap-2.5 px-2.5 py-2.5 text-left';
  return (
    <li
      className={cn(
        'flex items-start rounded-md transition-colors',
        // Tanlangani ustun fonidan aniq ajralsin: kulrang ustida kulrang
        // qo'shilib ketardi.
        active
          ? inSidebar
            ? 'bg-card shadow-sm ring-1 ring-border/70'
            : 'bg-muted'
          : inSidebar
            ? 'hover:bg-card/70'
            : 'hover:bg-muted/60',
      )}
    >
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            body,
            'cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
          )}
        >
          {children}
        </button>
      ) : (
        <div className={body}>{children}</div>
      )}
      {/* Hamkasb qo'ygan eslatmada amal bo'lmasligi mumkin — bo'sh menyu ochilmasin. */}
      {actions.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={menuLabel}
              // Bir qatorli qatorda foni hamma tomondan teng (4px) ichkarida;
              // `after` — barmoq uchun bosish joyi shu chetgacha.
              className="relative m-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/8 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 after:absolute after:-inset-1 data-[state=open]:bg-foreground/8 data-[state=open]:text-foreground"
            >
              <Ellipsis className="size-4" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {actions.map(({ label, icon: Icon, onSelect, danger }) => (
              <DropdownMenuItem
                key={label}
                onSelect={onSelect}
                className={danger ? 'text-destructive focus:text-destructive' : undefined}
              >
                <Icon />
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

/** Qatorlar yuklanmoqda — ro'yxat shaklida, kelganda sakramaydi. */
export function AssistantListLoading({ rows = 5 }: { rows?: number }) {
  return (
    <ul aria-busy className="space-y-1">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} aria-hidden className="flex items-center gap-3 px-2.5 py-3">
          <Skeleton className="h-3.5" style={{ width: `${48 + ((i * 17) % 32)}%` }} />
          <Skeleton className="ml-auto h-3 w-10" />
        </li>
      ))}
    </ul>
  );
}
