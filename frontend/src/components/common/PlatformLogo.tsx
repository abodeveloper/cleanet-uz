import { Droplets } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PlatformLogoProps {
  className?: string;
  iconClassName?: string;
}

/** SmartWash ERP platformasi logosi — statik, tenant tomonidan o'zgartirilmaydi */
export function PlatformLogo({ className, iconClassName }: PlatformLogoProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-teal-400 to-emerald-500 shadow-lg shadow-teal-900/30',
        className,
      )}
      aria-hidden
    >
      <Droplets className={cn('text-white', iconClassName ?? 'size-5')} />
    </div>
  );
}
