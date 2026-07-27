import { Check, Globe } from 'lucide-react';
import { useTranslation, type Locale } from '@/i18n';
import { useSavePreference } from '@/modules/auth';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const LOCALES: { value: Locale; labelKey: string; short: string }[] = [
  { value: 'uz-Latn', labelKey: 'locale.uzLatn', short: 'UZ' },
  { value: 'uz-Cyrl', labelKey: 'locale.uzCyrl', short: 'УЗ' },
  { value: 'ru', labelKey: 'locale.ru', short: 'RU' },
  { value: 'en', labelKey: 'locale.en', short: 'EN' },
];

interface LanguageSwitcherProps {
  variant?: 'default' | 'sidebar' | 'icon';
  className?: string;
}

export function LanguageSwitcher({
  variant = 'default',
  className,
}: LanguageSwitcherProps) {
  const { t, locale, setLocale } = useTranslation();
  const savePreference = useSavePreference();
  const current = LOCALES.find((l) => l.value === locale) ?? LOCALES[0];
  const applyLocale = (value: Locale) => {
    setLocale(value);
    savePreference({ preferredLocale: value });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={variant === 'icon' ? 'icon' : 'default'}
          className={cn(
            variant === 'sidebar' &&
              'h-9 w-full justify-start gap-2 rounded-md bg-sidebar-accent px-3 text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground',
            variant === 'default' &&
              'gap-2 rounded-md px-2.5 text-muted-foreground',
            variant === 'icon' && 'rounded-md text-muted-foreground',
            className,
          )}
        >
          <Globe className="size-4 shrink-0" />
          {variant !== 'icon' && (
            <span className="truncate text-sm font-medium">{current.short}</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>{t('locale.title')}</DropdownMenuLabel>
        {LOCALES.map(({ value, labelKey }) => (
          <DropdownMenuItem
            key={value}
            onClick={() => applyLocale(value)}
            className="justify-between"
          >
            {t(labelKey)}
            {locale === value && <Check className="size-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
