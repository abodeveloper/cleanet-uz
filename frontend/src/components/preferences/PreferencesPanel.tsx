import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeModeSwitcher } from './ThemeModeSwitcher';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

interface PreferencesPanelProps {
  className?: string;
}

export function PreferencesPanel({ className }: PreferencesPanelProps) {
  const { t } = useTranslation();

  return (
    <div className={cn('space-y-6', className)}>
      <div className="space-y-3">
        <div>
          <p className="text-sm font-medium">{t('locale.title')}</p>
          <p className="text-xs text-muted-foreground">{t('locale.description')}</p>
        </div>
        <LanguageSwitcher variant="default" className="w-full justify-start" />
      </div>
      <div className="space-y-3">
        <div>
          <p className="text-sm font-medium">{t('theme.title')}</p>
          <p className="text-xs text-muted-foreground">{t('theme.description')}</p>
        </div>
        <ThemeModeSwitcher variant="panel" />
      </div>
    </div>
  );
}

export function HeaderPreferences({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      <LanguageSwitcher variant="default" className="px-2" />
      <ThemeModeSwitcher variant="dropdown" />
    </div>
  );
}
