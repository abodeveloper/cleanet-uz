import { Snowflake } from 'lucide-react';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { useSnowStore } from '@/stores/snow-store';
import { useSnow } from './use-snow';

/** Profil menyusidagi «Qor» — faqat qor davrida, faqat shu qurilma uchun. */
export function SnowToggle({ variant }: { variant: 'menu' | 'sheet' }) {
  const { t } = useTranslation();
  const { season, on } = useSnow();
  const setOff = useSnowStore((s) => s.setOff);
  if (!season) return null;

  if (variant === 'menu') {
    return (
      <DropdownMenuItem
        role="menuitemcheckbox"
        aria-checked={on}
        // Menyu yopilmaydi — natijasi darhol ko'rinadi (mavzu tugmasidagidek).
        onSelect={(event) => {
          event.preventDefault();
          setOff(on);
        }}
      >
        <Snowflake className="size-4" />
        <span className="flex-1">{t('snow.toggle')}</span>
        {/* Bosishni qatorning o'zi oladi: ichidagi tugma ikki marta almashtirardi. */}
        <span inert className="flex">
          <Switch checked={on} onCheckedChange={() => undefined} />
        </span>
      </DropdownMenuItem>
    );
  }

  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 text-sm font-medium">
      <Snowflake className="size-5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">{t('snow.toggle')}</span>
      <Switch checked={on} onCheckedChange={(next) => setOff(!next)} />
    </label>
  );
}
