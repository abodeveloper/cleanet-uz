import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { CardFooter } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type TaskCardSecondaryAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  onClick?: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

/**
 * Vazifa kartasi pastki amallari:
 * 1) yordamchi — ikonka + matn (faqat ikonka chalkashtiradi)
 * 2) asosiy CTA — to'liq kenglik
 * Buyurtmani ko'rish bu yerda emas — sarlavha havolasi orqali.
 *
 * Telefonda asosiy tugma pastki menyu ustida turadi: kartaning oxirida bo'lsa,
 * haydovchi «Yetib keldim» uchun ikki ekran pastga tushardi (rahbar, 2026-12-20).
 * Faqat yashil ASOSIY tugma turadi — izoh va «bekor qilish» emas. Karta raqami ko'rinmaguncha
 * chiqmaydi (`mt-32` + bo'sh blokdagi `-mb-32`): aks holda pastdan chiqib
 * kelayotgan kartaning raqamini yopib, boshqa buyurtma tugmasi bosilardi.
 * Ishlashi uchun kartada `overflow-hidden` emas, `overflow-clip` bo'lsin.
 */
export function TaskCardFooter({
  secondary = [],
  primary,
  className,
}: {
  secondary?: TaskCardSecondaryAction[];
  primary?: ReactNode;
  className?: string;
}) {
  if (secondary.length === 0 && !primary) return null;

  return (
    <CardFooter
      className={cn(
        'flex-col items-stretch gap-3 border-t border-border/70 bg-muted/30 px-4 py-3 sm:px-6',
        // Quti yo'q — `sticky` butun karta bo'ylab ishlaydi.
        'group/footer max-lg:contents',
        className,
      )}
    >
      {secondary.length > 0 ? (
        <div
          role="toolbar"
          aria-label="Yordamchi amallar"
          className={cn(
            // Telefonda yonma-yon, sig'magani keyingi qatorga: ustma-ust uch-to'rt
            // qator asosiy tugmani ekrandan pastga surib yuborardi.
            'flex flex-wrap gap-2',
            '[&_button]:h-10 [&_button]:grow sm:[&_button]:grow-0',
            'max-lg:border-t max-lg:border-border/70 max-lg:bg-muted/30 max-lg:px-4 max-lg:py-3 sm:max-lg:px-6',
          )}
        >
          {secondary.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.key}
                type="button"
                size="sm"
                variant={action.destructive ? 'ghost' : 'outline'}
                disabled={action.disabled}
                className={cn(
                  'rounded-xl border-border/80 bg-card shadow-none',
                  action.destructive &&
                    'justify-center text-destructive hover:bg-destructive/10 hover:text-destructive',
                )}
                onClick={action.onClick}
              >
                <Icon className="size-4 shrink-0" />
                {action.label}
              </Button>
            );
          })}
        </div>
      ) : null}

      {primary ? (
        <div
          aria-hidden
          className="group-has-[[data-primary]>button.bg-primary]/footer:-mb-32 lg:hidden"
        />
      ) : null}
      {primary ? (
        <div
          data-primary
          className={cn(
            'flex w-full flex-col gap-2',
            'max-lg:rounded-b-lg max-lg:border-t max-lg:border-border/70 max-lg:bg-card max-lg:px-4 max-lg:py-3 sm:max-lg:px-6',
            // 4px menyu ostiga kiradi: menyu balandligi yozuvga qarab biroz o'zgaradi.
            'max-lg:has-[>button.bg-primary]:sticky max-lg:has-[>button.bg-primary]:bottom-[calc(var(--tabbar-height)-4px)] max-lg:has-[>button.bg-primary]:z-10 max-lg:has-[>button.bg-primary]:mt-32',
            '[&_button]:h-11 [&_button]:w-full [&_button]:rounded-xl [&_button]:text-sm',
            '[&_a]:inline-flex [&_a]:h-11 [&_a]:w-full [&_a]:items-center [&_a]:justify-center [&_a]:rounded-xl',
          )}
        >
          {primary}
        </div>
      ) : null}
    </CardFooter>
  );
}
