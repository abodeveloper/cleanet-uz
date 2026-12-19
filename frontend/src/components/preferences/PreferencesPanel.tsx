import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeModeSwitcher } from './ThemeModeSwitcher';
import { cn } from '@/lib/utils';

export function HeaderPreferences({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      <LanguageSwitcher variant="default" className="px-2" />
      <ThemeModeSwitcher variant="dropdown" />
    </div>
  );
}
