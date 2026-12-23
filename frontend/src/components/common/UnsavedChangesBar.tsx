import { ArrowRight, Check, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { HintTooltip } from './HintTooltip';

/**
 * Saqlanmagan o'zgarish paneli — sozlama sahifalarida ekran pastida
 * yopishib turadi va FAQAT o'zgarish bo'lganda chiziladi.
 *
 * Nega kerak: uzun sozlama sahifasida «Saqlash» eng pastda turardi va
 * tepada nimanidir o'zgartirgan rahbar uni ko'rmay chiqib ketardi. Panel
 * o'zgarish saqlanmaganini doim ko'rsatib turadi.
 *
 * Joylashuvi (2026-12-04): panel KONTENT kengligida, to'liq. Telefonda
 * pastki menyu (`z-30`, qotirilgan) USTIDA turadi. AI yordamchi tugmasi
 * headerda (2026-12-18), shuning uchun unga joy qoldirish shart emas.
 *
 * `onSave` berilmasa «Saqlash» `type="submit"` — panel forma ichida turadi.
 *
 * `problem` — saqlash xato maydon tufayli to'xtagan. Forma bir nechta sahifa va
 * bo'limga bo'lingan: xato ko'rinmayotgan bo'limda bo'lsa «Saqlash» bosilar,
 * hech narsa saqlanmas va sababi ham aytilmasdi (2026-12-23).
 */
export function UnsavedChangesBar({
  saving = false,
  disabled = false,
  onCancel,
  onSave,
  problem = null,
}: {
  saving?: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onSave?: () => void;
  problem?: { text: string; onShow: () => void } | null;
}) {
  const { t } = useTranslation();
  if (problem) {
    return (
      <div className="pointer-events-none sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 lg:bottom-9">
        <div
          role="alert"
          className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-card p-2 pl-3 shadow-xl ring-1 ring-destructive sm:pl-4"
        >
          <span className="size-2.5 shrink-0 rounded-full bg-destructive" aria-hidden />
          <p className="min-w-0 flex-1 py-1 text-sm">
            <span className="font-semibold">{t('common.unsavedChanges.notSaved')}</span> {problem.text}
          </p>
          <div className="flex gap-2 max-sm:w-full">
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-xl max-sm:flex-1"
              onClick={onCancel}
            >
              {t('common.actions.cancel')}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl max-sm:flex-1"
              onClick={problem.onShow}
            >
              {t('common.unsavedChanges.show')}
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div
      className="pointer-events-none sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 lg:bottom-9"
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
