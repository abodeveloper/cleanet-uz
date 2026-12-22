import { Monitor, Moon, Sun } from 'lucide-react';
import { useThemeStore, type ThemeMode } from '@/stores/theme-store';
import { useTranslation } from '@/i18n';
import { useSavePreference } from '@/modules/auth';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const MODES: { value: ThemeMode; icon: typeof Sun; labelKey: string }[] = [
  { value: 'light', icon: Sun, labelKey: 'theme.light' },
  { value: 'dark', icon: Moon, labelKey: 'theme.dark' },
  { value: 'system', icon: Monitor, labelKey: 'theme.system' },
];

interface ThemeModeSwitcherProps {
  /** `menu` — boshqa ochiladigan menyu ichidagi band (profil menyusi). */
  variant?: 'segment' | 'compact' | 'sidebar' | 'dropdown' | 'menu';
  className?: string;
}

export function ThemeModeSwitcher({
  variant = 'segment',
  className,
}: ThemeModeSwitcherProps) {
  const { t } = useTranslation();
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const savePreference = useSavePreference();
  const applyTheme = (mode: ThemeMode) => {
    setTheme(mode);
    savePreference({ themeMode: mode });
  };

  if (variant === 'dropdown' || variant === 'menu') {
    const activeMode = MODES.find((m) => m.value === theme) ?? MODES[2];
    const ActiveIcon = activeMode.icon;

    if (variant === 'menu') {
      // Ichma-ich menyu o'rniga uchta ikonka: bir bosishda almashadi va
      // menyu yopilmaydi — natijasi darhol ko'rinadi.
      return (
        <div className="flex items-center gap-2 px-2 py-1 text-sm">
          <ActiveIcon className="size-4 shrink-0" />
          <span className="flex-1">{t('theme.title')}</span>
          <div className="flex gap-0.5 rounded-md bg-muted p-0.5 dark:bg-white/8">
            {MODES.map(({ value, icon: Icon, labelKey }) => (
              <DropdownMenuItem
                key={value}
                role="menuitemradio"
                aria-checked={theme === value}
                aria-label={t(labelKey)}
                title={t(labelKey)}
                onSelect={(event) => {
                  event.preventDefault();
                  applyTheme(value);
                }}
                className={cn(
                  'size-7 cursor-pointer justify-center p-0 text-muted-foreground focus:bg-foreground/10 focus:text-foreground',
                  theme === value &&
                    'bg-card text-foreground shadow-sm focus:bg-card dark:bg-white/20 dark:focus:bg-white/20',
                )}
              >
                <Icon />
              </DropdownMenuItem>
            ))}
          </div>
        </div>
      );
    }

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            title={t(activeMode.labelKey)}
            aria-label={`${t('theme.title')}: ${t(activeMode.labelKey)}`}
            className={cn(
              'rounded-md text-muted-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground',
              className,
            )}
          >
            <ActiveIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuLabel>{t('theme.title')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(mode) => applyTheme(mode as ThemeMode)}
          >
            {MODES.map(({ value, icon: Icon, labelKey }) => (
              <DropdownMenuRadioItem key={value} value={value} className="min-h-10">
                <Icon />
                {t(labelKey)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  if (variant === 'compact') {
    const cycle: ThemeMode[] = ['light', 'dark', 'system'];
    const next = cycle[(cycle.indexOf(theme) + 1) % cycle.length];
    const activeMode = MODES.find((m) => m.value === theme) ?? MODES[2];
    const ActiveIcon = activeMode.icon;

    return (
      <button
        type="button"
        onClick={() => applyTheme(next)}
        title={t(activeMode.labelKey)}
        className={cn(
          'flex size-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
          className,
        )}
      >
        <ActiveIcon className="size-4" />
      </button>
    );
  }

  if (variant === 'segment') {
    return (
      <div
        role="radiogroup"
        aria-label={t('theme.title')}
        className={cn('flex gap-0.5 rounded-lg bg-muted p-0.5 dark:bg-white/8', className)}
      >
        {MODES.map(({ value, icon: Icon, labelKey }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            aria-label={t(labelKey)}
            title={t(labelKey)}
            onClick={() => applyTheme(value)}
            className={cn(
              'flex h-9 w-11 items-center justify-center rounded-md text-muted-foreground transition-colors',
              theme === value && 'bg-card text-foreground shadow-sm dark:bg-white/20',
            )}
          >
            <Icon className="size-[18px]" />
          </button>
        ))}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'grid grid-cols-3 gap-1',
        className,
      )}
    >
      {MODES.map(({ value, icon: Icon, labelKey }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => applyTheme(value)}
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-md px-2 py-2.5 text-[11px] font-medium transition-all',
              active
                ? 'bg-sidebar-muted/20 text-sidebar-foreground'
                : 'text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-foreground',
            )}
          >
            <Icon className="size-4" />
            <span className="leading-none">{t(labelKey)}</span>
          </button>
        );
      })}
    </div>
  );
}
