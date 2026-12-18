import { useState, type ComponentPropsWithoutRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, LogOut } from 'lucide-react';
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
  LanguageSwitcher,
  PreferencesPanel,
  ThemeModeSwitcher,
} from '@/components/preferences';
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
      className={cn('gap-2 rounded-md pl-1.5 pr-2', className)}
      {...props}
    >
      <UserAvatar
        avatarUrl={user?.avatarUrl}
        fullName={user?.fullName ?? ''}
        className="size-8"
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

function PersonalSheetItems({
  items,
  onOpen,
}: {
  items: readonly SettingsNavItem[];
  onOpen: (value: string) => void;
}) {
  const { t } = useTranslation();
  if (!items.length) return null;
  return (
    <div className="p-2">
      {items.map(({ value, labelKey, icon: Icon }) => (
        <button
          key={value}
          type="button"
          onClick={() => onOpen(value)}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-accent"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">{t(labelKey)}</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
        </button>
      ))}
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
  variant = 'dropdown',
}: {
  items: readonly SettingsNavItem[];
  onOpen: (value: string) => void;
  onLogout: () => void;
  variant?: 'dropdown' | 'sheet';
}) {
  const { t } = useTranslation();

  if (variant === 'sheet') {
    return (
      <div className="p-2">
        <PersonalSheetItems items={items} onOpen={onOpen} />
        {items.length > 0 && <div className="my-1 border-t border-divider" />}
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <LogOut className="size-4" />
          </span>
          <span className="min-w-0 flex-1">{t('common.logout')}</span>
        </button>
      </div>
    );
  }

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
  const { roles } = useLabels();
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
          onClick={() => setOpen(true)}
        />
        <MobileBottomSheet
          open={open}
          onOpenChange={setOpen}
          title={t('settings.tabs.profile')}
          // Pastda faqat «Chiqish»: shaxsiy bandlar yuqorida, aylanadigan
          // qismda — aks holda katta footer til/mavzu panelini siqib qo'yardi.
          footer={
            <UserMenuActions
              variant="sheet"
              items={[]}
              onOpen={handleOpen}
              onLogout={handleLogout}
            />
          }
        >
          <div className="border-b border-divider px-4 pb-4 pt-1">
            <UserIdentity user={user} roleLabel={roleLabel} size="lg" />
          </div>

          <div className="border-b border-divider px-4 py-4">
            <PreferencesPanel />
          </div>

          <PersonalSheetItems items={personalItems} onOpen={handleOpen} />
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

        <DropdownMenuSeparator />

        <UserMenuActions
          variant="dropdown"
          items={personalItems}
          onOpen={handleOpen}
          onLogout={handleLogout}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
