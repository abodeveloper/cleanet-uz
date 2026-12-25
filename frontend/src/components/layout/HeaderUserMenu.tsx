import { useState, type ComponentPropsWithoutRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ChevronDown, ChevronRight, Globe, LogOut, Palette } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MobileBottomSheet } from '@/components/common/MobileBottomSheet';
import { UserAvatar } from '@/components/common/UserAvatar';
import {
  CurrentLanguage,
  LanguageSwitcher,
  ThemeModeSwitcher,
} from '@/components/preferences';
import { SnowToggle } from '@/components/snow/SnowToggle';
import { cn } from '@/lib/utils';
import { canTuneWatchNotifications } from '@/modules/notifications';
import {
  PERSONAL_SETTINGS,
  personalSettingsHref,
  type SettingsNavItem,
} from '@/components/settings/settings-nav';

interface HeaderUserMenuProps {
  onLogout: () => void;
}

function UserMenuTrigger({
  user,
  firstName,
  className,
  ...props
}: {
  user: ReturnType<typeof useAuthStore.getState>['user'];
  firstName: string;
  className?: string;
} & ComponentPropsWithoutRef<typeof Button>) {
  return (
    <Button
      variant="ghost"
      className={cn('gap-2 rounded-md pl-1.5 pr-2 max-sm:px-0.5', className)}
      {...props}
    >
      <UserAvatar
        avatarUrl={user?.avatarUrl}
        fullName={user?.fullName ?? ''}
        className="size-8 max-lg:size-9"
        fallbackClassName="bg-primary/15 text-xs font-bold text-primary"
      />
      <span className="hidden max-w-24 truncate text-sm font-medium sm:inline">
        {firstName}
      </span>
      <ChevronDown className="hidden opacity-50 sm:block" />
    </Button>
  );
}

function UserIdentity({
  user,
  roleLabel,
  size = 'md',
}: {
  user: ReturnType<typeof useAuthStore.getState>['user'];
  roleLabel: string;
  size?: 'md' | 'lg';
}) {
  const avatarSize = size === 'lg' ? 'size-12' : 'size-10';
  const fallbackText = size === 'lg' ? 'text-sm' : 'text-xs';

  return (
    <div className="flex min-w-0 items-center gap-3">
      <UserAvatar
        avatarUrl={user?.avatarUrl}
        fullName={user?.fullName ?? ''}
        className={cn(avatarSize, 'shrink-0')}
        fallbackClassName={cn(
          'bg-primary/15 font-bold text-primary',
          fallbackText,
        )}
      />
      <div className="min-w-0 flex-1 overflow-hidden">
        <p
          className={cn(
            'truncate font-semibold text-foreground',
            size === 'lg' ? 'text-base' : 'text-sm',
          )}
          title={user?.fullName ?? undefined}
        >
          {user?.fullName}
        </p>
        <p className="truncate text-xs text-muted-foreground">{roleLabel}</p>
      </div>
    </div>
  );
}

const SHEET_ROW =
  'flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors hover:bg-accent';

/**
 * Telefondagi profil oynasi — oddiy ro'yxat. Ilgari oynaning yarmini til va
 * mavzu plitkalari egallab, shaxsiy bandlar pastda ko'rinmay qolardi (rahbar,
 * 2026-12-20). Til kamdan-kam almashadi: bitta qator, bosilsa shu joyda ochiladi.
 */
function ProfileSheetBody({
  user,
  roleLabel,
  items,
  onOpen,
  onLogout,
}: {
  user: ReturnType<typeof useAuthStore.getState>['user'];
  roleLabel: string;
  items: readonly SettingsNavItem[];
  onOpen: (value: string) => void;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const [languageOpen, setLanguageOpen] = useState(false);

  return (
    <div className="px-2">
      {/* Ism qatorining o'zi profilga olib boradi — alohida «Profil» bandi yo'q. */}
      <button
        type="button"
        onClick={() => onOpen('profile')}
        aria-label={t('settings.tabs.profile')}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-accent"
      >
        <span className="min-w-0 flex-1">
          <UserIdentity user={user} roleLabel={roleLabel} size="lg" />
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground/60" />
      </button>

      <div className="mx-3 my-1.5 border-t border-divider" />

      {/* Telefonda tepada faqat «Cleanet» — korxona nomi shu yerda, to'liq.
          O'z qatorida: ism va lavozim ostida turganda kartani buzardi (rahbar,
          2026-12-23). Havola emas, shuning uchun «›» yo'q. */}
      {user?.companyName ? (
        <>
          <div className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm font-medium">
            <Building2 className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1 break-words leading-snug">{user.companyName}</span>
          </div>
          <div className="mx-3 my-1.5 border-t border-divider" />
        </>
      ) : null}

      {items
        .filter((i) => i.value !== 'profile')
        .map(({ value, labelKey, icon: Icon }) => (
          <button key={value} type="button" onClick={() => onOpen(value)} className={SHEET_ROW}>
            <Icon className="size-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">{t(labelKey)}</span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground/60" />
          </button>
        ))}

      <div className="mx-3 my-1.5 border-t border-divider" />

      <button
        type="button"
        aria-expanded={languageOpen}
        onClick={() => setLanguageOpen((v) => !v)}
        className={SHEET_ROW}
      >
        <Globe className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">{t('locale.title')}</span>
        <span className="font-normal text-muted-foreground">
          <CurrentLanguage />
        </span>
        <ChevronDown
          className={cn(
            'size-5 shrink-0 text-muted-foreground/60 transition-transform',
            languageOpen && 'rotate-180',
          )}
        />
      </button>
      {languageOpen && <LanguageSwitcher variant="list" className="ml-8" />}

      <div className="flex min-h-12 items-center gap-3 px-3 text-sm font-medium">
        <Palette className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">{t('theme.title')}</span>
        <ThemeModeSwitcher variant="segment" />
      </div>

      <SnowToggle variant="sheet" />

      <div className="mx-3 my-1.5 border-t border-divider" />

      <button
        type="button"
        onClick={onLogout}
        className={cn(SHEET_ROW, 'text-destructive hover:bg-destructive/10')}
      >
        <LogOut className="size-5 shrink-0" />
        {t('common.logout')}
      </button>
    </div>
  );
}

/**
 * Shaxsiy sozlamalar shu menyuda (2026-12-04): xodimning menyusida endi
 * «Sozlamalar» bandi yo'q, rahbarning «Sozlamalar» i esa faqat korxonaniki.
 */
function UserMenuActions({
  items,
  onOpen,
  onLogout,
}: {
  items: readonly SettingsNavItem[];
  onOpen: (value: string) => void;
  onLogout: () => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      {items.map(({ value, labelKey, icon: Icon }) => (
        <DropdownMenuItem key={value} onClick={() => onOpen(value)}>
          <Icon className="size-4" />
          {t(labelKey)}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={onLogout}
        className="text-destructive focus:text-destructive"
      >
        <LogOut className="size-4" />
        {t('common.logout')}
      </DropdownMenuItem>
    </>
  );
}

export function HeaderUserMenu({ onLogout }: HeaderUserMenuProps) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { t } = useTranslation();
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { positions: roles } = useLabels();
  const [open, setOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 1023px)');

  const firstName = user?.fullName?.split(' ')[0] ?? '';
  const roleLabel = user ? roles[user.role] ?? user.role : '';

  // Bildirishnomalarim — Sozlamalar sahifasidagi bilan bir xil shart.
  const personalItems = PERSONAL_SETTINGS.filter(
    (i) =>
      i.value !== 'my-notifications' ||
      (canTuneWatchNotifications(user?.role) && user?.role !== 'super_admin'),
  );

  const handleOpen = (value: string) => {
    setOpen(false);
    navigate(personalSettingsHref(value));
  };

  const handleLogout = () => {
    setOpen(false);
    onLogout();
  };

  if (isMobile) {
    return (
      <>
        <UserMenuTrigger
          user={user}
          firstName={firstName}
          aria-label={t('settings.tabs.profile')}
          onClick={() => setOpen(true)}
        />
        <MobileBottomSheet
          open={open}
          onOpenChange={setOpen}
          title={t('settings.tabs.profile')}
          className="max-h-[calc(100dvh-3rem)]"
        >
          <ProfileSheetBody
            user={user}
            roleLabel={roleLabel}
            items={personalItems}
            onOpen={handleOpen}
            onLogout={handleLogout}
          />
        </MobileBottomSheet>
      </>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <UserMenuTrigger user={user} firstName={firstName} />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="p-2.5 font-normal">
          <UserIdentity user={user} roleLabel={roleLabel} />
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        {/* Til va mavzu kam o'zgaradi — headerda doimiy joy egallamasin. */}
        <LanguageSwitcher variant="menu" />
        <ThemeModeSwitcher variant="menu" />
        <SnowToggle variant="menu" />

        <DropdownMenuSeparator />

        <UserMenuActions
          items={personalItems}
          onOpen={handleOpen}
          onLogout={handleLogout}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
