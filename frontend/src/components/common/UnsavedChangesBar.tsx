import { Check, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { HintTooltip } from './HintTooltip';
import { cn } from '@/lib/utils';

/**
 * Saqlanmagan o'zgarish paneli — sozlama sahifalarida ekran pastida
 * yopishib turadi va FAQAT o'zgarish bo'lganda chiziladi.
 *
 * Nega kerak: uzun sozlama sahifasida «Saqlash» eng pastda turardi va
 * tepada nimanidir o'zgartirgan rahbar uni ko'rmay chiqib ketardi. Panel
 * o'zgarish saqlanmaganini doim ko'rsatib turadi.
 *
 * Joylashuvi ikki qo'shnisiga moslangan:
 * - telefon kengligida pastki menyu (`z-30`, qotirilgan) USTIDA turadi;
 * - o'ng tomonda AI yordamchi tugmasi uchun joy qoldiriladi (`mr-16`);
 * - markazi AI tugmasi markazi bilan BIR chiziqda: panel 56 px (`p-2` +
 *   `h-10`), tugma 48 px (`AiAssistantWidget`: `bottom-[6rem]` / `lg:bottom-10`),
 *   shuning uchun panel 4 px yuqoriroq (`5.75rem` / `lg:bottom-9`). Tugma
 *   joyi o'zgarsa bu yerni ham moslang.
 *
 * `onSave` berilmasa «Saqlash» `type="submit"` — panel forma ichida turadi.
 *
 * `centered` — tor, o'rtadagi forma (tafsilot andozasi, `max-w-4xl`): katta
 * ekranda AI tugmasi formadan uzoqda, o'ngdagi joy kerak emas — aks holda
 * panel kartalardan qisqa bo'lib «kesilgan» ko'rinardi.
 */
export function UnsavedChangesBar({
  saving = false,
  disabled = false,
  onCancel,
  onSave,
  centered = false,
}: {
  centered?: boolean;
  saving?: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onSave?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        'pointer-events-none sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 mr-16 lg:bottom-9 lg:mr-[4.5rem]',
        centered && 'xl:mr-0',
      )}
    >
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-card/95 p-2 pl-3 shadow-xl ring-1 ring-border backdrop-blur-md sm:pl-4">
        <span className="relative flex size-2.5 shrink-0" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2.5 rounded-full bg-amber-500" />
        </span>
        {/* Tor ekranda to'liq jumla kesilib qolardi («O'zgaris…»). */}
        <p className="min-w-0 flex-1 truncate text-sm font-medium">
          <span className="sm:hidden">{t('common.unsavedChanges.short')}</span>
          <span className="hidden sm:inline">{t('common.unsavedChanges.long')}</span>
        </p>
        <Button
          type="button"
          variant="ghost"
          className="hidden h-10 rounded-xl sm:inline-flex"
          disabled={saving}
          onClick={onCancel}
        >
          {t('common.actions.cancel')}
        </Button>
        <HintTooltip label={t('common.actions.cancel')}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 shrink-0 rounded-xl sm:hidden"
            aria-label={t('common.actions.cancel')}
            disabled={saving}
            onClick={onCancel}
          >
            <X className="size-4" />
          </Button>
        </HintTooltip>
        <Button
          type={onSave ? 'button' : 'submit'}
          className="h-10 shrink-0 rounded-xl px-5 font-semibold"
          disabled={disabled || saving}
          onClick={onSave}
        >
          <Check className="size-4" />
          {saving ? t('common.actions.saving') : t('common.actions.save')}
        </Button>
      </div>
    </div>
  );
}
