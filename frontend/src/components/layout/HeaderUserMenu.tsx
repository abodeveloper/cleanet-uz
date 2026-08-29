import { useState, type ComponentPropsWithoutRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, LogOut, Settings } from 'lucide-react';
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
import { HeaderPreferences, PreferencesPanel } from '@/components/preferences';
import { cn } from '@/lib/utils';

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
      <span className="hidden max-w-[96px] truncate text-sm font-medium sm:inline">
        {firstName}
      </span>
    </Button>
  );
}

function UserMenuActions({
  onSettings,
  onLogout,
  variant = 'dropdown',
}: {
  onSettings: () => void;
  onLogout: () => void;
  variant?: 'dropdown' | 'sheet';
}) {
  const { t } = useTranslation();

  if (variant === 'sheet') {
    return (
      <div className="divide-y divide-divider p-2">
        <button
          type="button"
          onClick={onSettings}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition-colors hover:bg-accent"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Settings className="size-4" />
          </span>
          <span className="min-w-0 flex-1">{t('common.settings')}</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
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
      <DropdownMenuItem onClick={onSettings}>
        <Settings className="size-4" />
        {t('common.settings')}
      </DropdownMenuItem>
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
  const showPreferencesInSheet = useMediaQuery('(max-width: 639px)');

  const firstName = user?.fullName?.split(' ')[0] ?? '';
  const roleLabel = user ? roles[user.role] ?? user.role : '';

  const handleSettings = () => {
    setOpen(false);
    navigate('/settings');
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
          footer={
            <UserMenuActions
              variant="sheet"
              onSettings={handleSettings}
              onLogout={handleLogout}
            />
          }
        >
          <div className="flex items-center gap-3 border-b border-divider px-4 pb-4 pt-1">
            <UserAvatar
              avatarUrl={user?.avatarUrl}
              fullName={user?.fullName ?? ''}
              className="size-12"
              fallbackClassName="bg-primary/15 text-sm font-bold text-primary"
            />
            <div className="min-w-0">
              <p className="truncate text-base font-semibold">{user?.fullName}</p>
              <p className="truncate text-sm text-muted-foreground">{roleLabel}</p>
            </div>
          </div>

          {showPreferencesInSheet && (
            <div className="px-4 py-4">
              <PreferencesPanel />
            </div>
          )}
        </MobileBottomSheet>
      </>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <UserMenuTrigger user={user} firstName={firstName} />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium">{user?.fullName}</p>
          <p className="truncate text-xs text-muted-foreground">{roleLabel}</p>
        </DropdownMenuLabel>

        <div className="px-2 py-2 sm:hidden">
          <HeaderPreferences className="justify-center gap-2" />
        </div>

        <DropdownMenuSeparator className="sm:hidden" />

        <UserMenuActions
          variant="dropdown"
          onSettings={handleSettings}
          onLogout={handleLogout}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
