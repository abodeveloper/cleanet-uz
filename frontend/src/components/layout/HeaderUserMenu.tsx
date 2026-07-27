import { useNavigate } from 'react-router-dom';
import { LogOut, Settings } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserAvatar } from '@/components/common/UserAvatar';
import { HeaderPreferences } from '@/components/preferences';

interface HeaderUserMenuProps {
  onLogout: () => void;
}

export function HeaderUserMenu({ onLogout }: HeaderUserMenuProps) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { t } = useTranslation();
  const { roles } = useLabels();

  const firstName = user?.fullName?.split(' ')[0] ?? '';
  const roleLabel = user ? roles[user.role] ?? user.role : '';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="gap-2 rounded-md pl-1.5 pr-2">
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

        <DropdownMenuItem onClick={() => navigate('/settings')}>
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
