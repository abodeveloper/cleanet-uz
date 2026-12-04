import { cn } from '@/lib/utils';
import { CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * Ikonka chipli bo'lim sarlavhasi — sozlamalar kartalari bir xil ko'rinishda.
 *
 * `action` — sarlavha yonidagi boshqaruv (masalan yoqish/o'chirish tugmasi).
 * Bitta switch uchun alohida karta ichi yasamaslik uchun kerak.
 * `children` — izoh ostidagi kichik amal (masalan «Namunani ko'rish»): u uchun
 * alohida `CardContent` ochilsa karta o'rtasidan chiziq bilan bo'linib qolardi.
 */
export function SectionHeader({
  icon: Icon,
  title,
  description,
  action,
  children,
  tone = 'default',
}: {
  /** lucide ikonkasi yoki brend glifi (`social-icons`). */
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  /** Ikonka rangi ma'no bilan: `danger` — kutayotgan muammo, `success` — hammasi joyida. */
  tone?: 'default' | 'danger' | 'success';
}) {
  return (
    <CardHeader>
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            tone === 'danger'
              ? 'bg-red-500/10 text-red-600 dark:text-red-400'
              : tone === 'success'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-primary/10 text-primary',
          )}
        >
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="mt-1">{description}</CardDescription>}
          {children ? <div className="mt-3">{children}</div> : null}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </CardHeader>
  );
}
