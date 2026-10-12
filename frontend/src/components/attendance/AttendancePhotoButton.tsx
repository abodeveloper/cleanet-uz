import { Camera } from 'lucide-react';
import { useTranslation } from '@/i18n';

/** Vaqt yonidagi kichik tugma — o'sha belgilashning suratini ochadi. */
export function AttendancePhotoButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={t('attendance.photo.view')}
      aria-label={t('attendance.photo.view')}
      className="inline-flex h-6 items-center gap-1 rounded-full bg-primary/10 px-2 text-[11px] font-medium text-primary transition hover:bg-primary/20"
    >
      <Camera className="size-3" />
      {t('attendance.photo.short')}
    </button>
  );
}
