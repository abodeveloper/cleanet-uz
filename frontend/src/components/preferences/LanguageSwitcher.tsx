import { Check, Globe } from 'lucide-react';
import { useTranslation, type Locale } from '@/i18n';
import { useSavePreference } from '@/modules/auth';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';

/**
 * Nom o'z yozuvida (`locale.names.*`), o'zbek variantlarida yozuv QAVSDA
 * emas, belgida (`locale.scripts.*`). Yangi alifbo lotinning yonida —
 * ikkalasi lotin.
 */
const LOCALES: {
  value: Locale;
  nameKey: string;
  scriptKey?: string;
  isNew?: boolean;
  short: string;
}[] = [
  { value: 'uz-Latn', nameKey: 'locale.names.uzLatn', scriptKey: 'locale.scripts.latin', short: 'UZ' },
  {
    value: 'uz-New',
    nameKey: 'locale.names.uzNew',
    scriptKey: 'locale.scripts.newLatin',
    isNew: true,
    short: 'ÖZ',
  },
  { value: 'uz-Cyrl', nameKey: 'locale.names.uzCyrl', scriptKey: 'locale.scripts.cyrillic', short: 'УЗ' },
  { value: 'ru', nameKey: 'locale.names.ru', short: 'RU' },
  { value: 'en', nameKey: 'locale.names.en', short: 'EN' },
];

function ScriptBadge({ label, isNew }: { label: string; isNew?: boolean }) {
  return (
    <Badge
      variant={isNew ? 'default' : 'muted'}
      className="shrink-0 px-1.5 py-0 text-[10px] font-medium leading-4"
    >
      {label}
    </Badge>
  );
}

interface LanguageSwitcherProps {
  /** `menu` — boshqa ochiladigan menyu ichidagi band (profil menyusi); `list` — telefondagi oynada. */
  variant?: 'default' | 'sidebar' | 'icon' | 'list' | 'menu';
  className?: string;
}

/** Tanlangan til nomi — o'z yozuvida. */
export function CurrentLanguage() {
  const { t, locale } = useTranslation();
  return <>{t((LOCALES.find((l) => l.value === locale) ?? LOCALES[0]).nameKey)}</>;
}

export function LanguageSwitcher({
  variant = 'default',
  className,
}: LanguageSwitcherProps) {
  const { t, locale, setLocale } = useTranslation();
  const savePreference = useSavePreference();
  const current = LOCALES.find((l) => l.value === locale) ?? LOCALES[0];
  const applyLocale = async (value: Locale) => {
    try {
      await setLocale(value);
    } catch {
      appToast.error(t('common.pageLoadError.title'));
      return;
    }
    savePreference({ preferredLocale: value });
  };

  if (variant === 'list') {
    return (
      <div role="radiogroup" aria-label={t('locale.title')} className={className}>
        {LOCALES.map(({ value, nameKey, scriptKey, isNew }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={locale === value}
            onClick={() => void applyLocale(value)}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm transition-colors hover:bg-accent"
          >
            <span className="min-w-0 truncate">{t(nameKey)}</span>
            {scriptKey && <ScriptBadge label={t(scriptKey)} isNew={isNew} />}
            {locale === value && <Check className="ml-auto size-5 shrink-0 text-primary" />}
          </button>
        ))}
      </div>
    );
  }

  const options = LOCALES.map(({ value, nameKey, scriptKey, isNew }) => (
    <DropdownMenuItem
      key={value}
      onClick={() => void applyLocale(value)}
      className="gap-2"
    >
      <span className="min-w-0 truncate">{t(nameKey)}</span>
      {scriptKey && <ScriptBadge label={t(scriptKey)} isNew={isNew} />}
      {locale === value && <Check className="ml-auto size-4 shrink-0 text-primary" />}
    </DropdownMenuItem>
  ));

  if (variant === 'menu') {
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <Globe />
          <span className="flex-1">{t('locale.title')}</span>
          <span className="text-xs text-muted-foreground">{current.short}</span>
        </DropdownMenuSubTrigger>
        <DropdownMenuPortal>
          <DropdownMenuSubContent className="w-52">{options}</DropdownMenuSubContent>
        </DropdownMenuPortal>
      </DropdownMenuSub>
    );
  }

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
        {options}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
