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
  actionBelow = false,
}: {
  /** lucide ikonkasi yoki brend glifi (`social-icons`). */
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  /** Ikonka rangi ma'no bilan: `danger` — kutayotgan muammo, `success` — hammasi joyida. */
  tone?: 'default' | 'danger' | 'success';
  /** Telefonda tugma izoh OSTIDA, to'liq enda: nomi uzun tugma sarlavhani siqardi. */
  actionBelow?: boolean;
}) {
  return (
    <CardHeader>
      {/* Izoh alohida katakda: telefonda u tugma OSTIDAN to'liq kenglikda
          ketadi — yonida turganda 87px ga siqilib, besh qatorga tushardi. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3">
        <span
          className={cn(
            'row-span-2 flex size-9 shrink-0 items-center justify-center rounded-lg',
            tone === 'danger'
              ? 'bg-red-500/10 text-red-600 dark:text-red-400'
              : tone === 'success'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-primary/10 text-primary',
          )}
        >
          <Icon className="size-[18px]" />
        </span>
        <CardTitle className={cn('min-w-0', !action ? 'col-span-2' : actionBelow && 'max-sm:col-span-2')}>{title}</CardTitle>
        {action && (
          <div
            className={cn(
              'shrink-0 sm:row-span-2',
              actionBelow &&
                'max-sm:order-last max-sm:col-span-3 max-sm:mt-3 max-sm:[&>*]:h-10 max-sm:[&>*]:w-full',
            )}
          >
            {action}
          </div>
        )}
        {description || children ? (
          <div className={cn('col-start-2 min-w-0', action ? 'max-sm:col-span-2' : 'col-span-2')}>
            {description && <CardDescription className="mt-1">{description}</CardDescription>}
            {children ? <div className="mt-3">{children}</div> : null}
          </div>
        ) : null}
      </div>
    </CardHeader>
  );
}
