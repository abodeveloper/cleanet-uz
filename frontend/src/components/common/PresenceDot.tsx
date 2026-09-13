import { cn } from '@/lib/utils';

/** Avatar burchagidagi onlayn nuqta. */
export function PresenceDot({
  online,
  className,
}: {
  online?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'absolute bottom-0.5 right-0.5 size-2.5 rounded-full ring-2 ring-card',
        online ? 'bg-emerald-500' : 'bg-muted-foreground/40',
        className,
      )}
      aria-hidden
    />
  );
}
