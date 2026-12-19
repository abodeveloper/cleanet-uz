import { useState } from 'react';
import Lightbox from 'yet-another-react-lightbox';
import { Images, TriangleAlert } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/** Telefonda bir qatorga sig'adigani; qolgani «+N». */
const CARD_PHOTOS = 4;

interface DefectViewProps {
  photos?: string[] | null;
  note?: string | null;
  /**
   * `block` — ixcham sariq ogohlantirish (yuvuvchi/qadoqlovchi kartalari uchun):
   *   sarlavha + izoh + "N ta rasm" tugmasi. Rasmlar faqat bosilganda ochiladi.
   * `inline` — kichik nusxalar (thumbnails) + izoh (dialog ichida).
   * `cell` — jadval ustunida: izoh + rasm tugmasi (qator balandligini oshirmaydi).
   * `card` — haydovchining buyum kartasida: bir qator izoh, ostida kichik nusxalar.
   * `link` — qator o‘ngida tugma: «Nuqson bor, ko‘rish uchun bosing».
   */
  variant?: 'block' | 'inline' | 'cell' | 'card' | 'link';
  className?: string;
  /** Blok sarlavhasi (standart: "Nuqson"). Qayta yuvish sababi uchun boshqacha beriladi. */
  title?: string;
}

/**
 * Buyum nuqsonini ko'rsatadi. Rasm(lar) chiroyli lightbox galereyada ochiladi.
 * Nuqson bo'lmasa hech narsa render qilmaydi.
 */
export function DefectView({
  photos,
  note,
  variant = 'block',
  className,
  title,
}: DefectViewProps) {
  const { t } = useTranslation();
  const [index, setIndex] = useState<number | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const pics = (photos ?? []).filter(Boolean);
  if (!pics.length && !note) return null;

  const slides = pics.map((p) => ({ src: mediaUrl(p) ?? '' }));

  const lightbox = slides.length > 0 && (
    <Lightbox
      open={index !== null}
      index={index ?? 0}
      close={() => setIndex(null)}
      slides={slides}
    />
  );

  const openGallery = () => {
    if (pics.length) setIndex(0);
    else setNoteOpen(true);
  };

  // Qator o‘ngida — bosing, galereya ochiladi (rasm yo‘q bo‘lsa izoh).
  if (variant === 'link') {
    return (
      <>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={openGallery}
          className={cn('shrink-0', className)}
        >
          <TriangleAlert className="size-3.5 text-amber-600" />
          {t('orderDetail.defect.clickToView')}
        </Button>
        {lightbox}
        <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{title ?? t('orderDetail.defect.title')}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              <p className="whitespace-pre-wrap text-sm">{note}</p>
            </DialogBody>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  // Ixcham blok — rasmlar joy egallamaydi, "N ta rasm" tugmasi orqali ochiladi.
  if (variant === 'block') {
    return (
      <div
        className={cn(
          'rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-800/50 dark:bg-amber-400/12',
          className,
        )}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-amber-800 dark:text-amber-300">
            <TriangleAlert className="size-4" />
            {title ?? t('orderDetail.defect.title')}
          </span>
          {note && (
            <span className="min-w-0 text-sm text-amber-900 dark:text-amber-100">
              {note}
            </span>
          )}
          {pics.length > 0 && (
            <button
              type="button"
              onClick={() => setIndex(0)}
              className="tap ml-auto inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300/70 bg-amber-100/60 px-2 py-1 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-700/50 dark:bg-amber-400/12 dark:text-amber-200"
            >
              <Images className="size-3.5" />
              {t('orderDetail.defect.viewPhotos', { count: pics.length })}
            </button>
          )}
        </div>
        {lightbox}
      </div>
    );
  }

  // Buyum kartasi — ramkasiz: karta ichida yana quti tarqoq ko'rinardi.
  if (variant === 'card') {
    const shown = pics.slice(0, CARD_PHOTOS);
    const rest = pics.length - shown.length;
    return (
      <div className={cn('space-y-1.5', className)}>
        <p className="flex items-start gap-1.5 text-xs leading-snug text-amber-800 dark:text-amber-300">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          <span className="line-clamp-2 min-w-0">{note || t('orderDetail.defect.title')}</span>
        </p>
        {pics.length > 0 ? (
          <div className="flex gap-1.5">
            {shown.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={t('orderDetail.defect.viewPhotos', { count: pics.length })}
                className="relative size-11 shrink-0 overflow-hidden rounded-md border bg-muted"
              >
                <img src={mediaUrl(p) ?? ''} alt="" className="size-full object-cover" />
                {rest > 0 && i === shown.length - 1 ? (
                  <span className="absolute inset-0 grid place-items-center bg-black/55 text-xs font-semibold text-white">
                    +{rest + 1}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}
        {lightbox}
      </div>
    );
  }

  // Jadval ustuni — kichik nusxalar + izoh (har rasm galereyada ochiladi).
  if (variant === 'cell') {
    return (
      <div className={cn('min-w-[8.5rem] space-y-1.5', className)}>
        {title != null ? (
          <p className="text-[11px] font-medium text-muted-foreground">{title}</p>
        ) : null}
        {pics.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {pics.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={t('orderDetail.defect.viewPhotos', { count: pics.length })}
                className="size-9 shrink-0 overflow-hidden rounded-md border border-border/70 bg-muted/40 shadow-sm transition hover:border-amber-400/60 hover:ring-2 hover:ring-amber-400/25"
              >
                <img
                  src={mediaUrl(p) ?? ''}
                  alt=""
                  className="size-full object-cover"
                />
              </button>
            ))}
          </div>
        ) : null}
        {note ? (
          <div
            className="flex items-start gap-1.5 rounded-md border border-amber-200/80 bg-amber-50 px-2 py-1 dark:border-amber-800/40 dark:bg-amber-400/12"
            title={note}
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="line-clamp-2 min-w-0 text-xs leading-snug text-amber-950 dark:text-amber-100">
              {note}
            </p>
          </div>
        ) : null}
        {lightbox}
      </div>
    );
  }

  // Inline — thumbnaillar (dialog ichida joy muhim emas).
  return (
    <div className={cn('space-y-2', className)}>
      {pics.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {pics.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIndex(i)}
              className="size-16 overflow-hidden rounded-md border border-border/60 bg-muted transition-transform hover:scale-[1.03]"
            >
              <img src={mediaUrl(p) ?? ''} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {note && <p className="whitespace-pre-wrap text-sm">{note}</p>}
      {lightbox}
    </div>
  );
}
