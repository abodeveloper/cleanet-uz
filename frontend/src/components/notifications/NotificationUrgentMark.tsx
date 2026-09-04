import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Sarlavhadagi «Shoshilinch» yonidagi ogohlantirish — qizil AlertTriangle.
 * Chapdagi kategoriya ikonkasidan alohida (u yerda qizil aybdorlik hissi beradi).
 */
export function NotificationUrgentMark({ className }: { className?: string }) {
  return (
    <AlertTriangle
      className={cn(
        'mt-0.5 size-3.5 shrink-0 text-red-600 dark:text-red-400',
        className,
      )}
      aria-hidden
    />
  );
}
