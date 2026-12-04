import { useEffect, useRef } from 'react';
import { publishUnsavedBarTop } from './unsaved-bar-store';
import { Check, X } from 'lucide-react';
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
 * panel ko'ringan paytda uning USTIGA ko'tariladi (`useUnsavedBarTop`).
 * Rad etilgan: tugma uchun o'ngdan joy qoldirish (`mr-16`) — panel kartalardan
 * qisqa bo'lib, «yarim kesilgan» ko'rinardi (foydalanuvchi ko'rsatgan).
 *
 * `onSave` berilmasa «Saqlash» `type="submit"` — panel forma ichida turadi.
 */
export function UnsavedChangesBar({
  saving = false,
  disabled = false,
  onCancel,
  onSave,
}: {
  saving?: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onSave?: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = Symbol('unsaved-bar');
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const visible = rect.top < window.innerHeight && rect.bottom > 0;
      publishUnsavedBarTop(id, visible ? Math.round(window.innerHeight - rect.top) : null);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    // Sahifa ichidagi aylanadigan konteynerlar ham hisobga olinsin (capture).
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      publishUnsavedBarTop(id, null);
    };
  }, []);
  return (
    <div
      ref={ref}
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
