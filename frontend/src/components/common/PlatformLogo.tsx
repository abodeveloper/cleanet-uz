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
        'flex shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-primary to-[#0f9f3f] shadow-lg shadow-[rgb(0_42_48_/0.3)]',
        className,
      )}
      aria-hidden
    >
      <Droplets className={cn('text-white', iconClassName ?? 'size-5')} />
    </div>
  );
}
