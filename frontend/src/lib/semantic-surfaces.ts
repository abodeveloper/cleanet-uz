import { cn } from '@/lib/utils';

/**
 * Dark rejimda shu rangning yumshoq tusi (`*-400/10`): karta neytral kulrang,
 * shuning uchun tus toza ko'rinadi. Oldingi qora asos «teshik»ka o'xshardi.
 */
export function surfaceWarning(className?: string) {
  return cn(
    'rounded-lg border',
    'border-amber-200/90 bg-amber-50 text-amber-950',
    'dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200',
    className,
  );
}

export function surfaceDestructive(className?: string) {
  return cn(
    'rounded-lg border',
    'border-red-200/90 bg-red-50 text-red-950',
    'dark:border-red-400/25 dark:bg-red-400/10 dark:text-red-200',
    className,
  );
}

export function surfaceOrange(className?: string) {
  return cn(
    'rounded-lg border',
    'border-orange-200/90 bg-orange-50 text-orange-950',
    'dark:border-orange-400/25 dark:bg-orange-400/10 dark:text-orange-200',
    className,
  );
}

export function surfaceInsetPanel(className?: string) {
  return cn(
    'rounded-xl border border-border bg-muted/25',
    'dark:border-white/10 dark:bg-white/5',
    className,
  );
}

export function iconToneSurface(
  light: string,
  darkBorder: string,
  darkText: string,
  className?: string,
) {
  return cn(
    light,
    'dark:border dark:bg-white/5',
    darkBorder,
    darkText,
    className,
  );
}
