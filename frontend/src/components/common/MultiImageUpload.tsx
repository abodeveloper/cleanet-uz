import { useRef, useState, useEffect } from 'react';
import { ImageUp, Loader2, X } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { useUploadPaymentReceipt } from '@/modules/payments';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

interface MultiImageUploadProps {
  value: string[];
  onChange: (urls: string[]) => void;
  disabled?: boolean;
  max?: number;
}

/**
 * Bir nechta rasm yuklash: kichik nusxalar (o'chirish tugmasi bilan) + qo'shish
 * plitkasi. Rasmlar `/uploads/evidence` orqali yuklanadi (URL massiv qaytadi).
 */
export function MultiImageUpload({
  value,
  onChange,
  disabled,
  max = 10,
}: MultiImageUploadProps) {
  const { t } = useTranslation();
  const upload = useUploadPaymentReceipt();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadingCount, setUploadingCount] = useState(0);
  // Joriy qiymatni ref'da ushlaymiz — bir nechta yuklash paralel tugaganda
  // eng oxirgi ro'yxatga qo'shish uchun (stale closure'dan qochish).
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });

  const atMax = value.length >= max;

  const handleFiles = async (files: FileList | null) => {
    const list = Array.from(files ?? []).filter((f) =>
      f.type.startsWith('image/'),
    );
    const room = max - valueRef.current.length;
    const batch = list.slice(0, Math.max(0, room));
    if (!batch.length) return;

    setUploadingCount((c) => c + batch.length);
    // Har bir yuklash mustaqil promise — bitta useMutation'ni tsiklda .mutate
    // qilish callback'larni buzadi, shuning uchun mutateAsync + allSettled.
    const results = await Promise.allSettled(
      batch.map((file) => upload.mutateAsync(file)),
    );
    setUploadingCount((c) => Math.max(0, c - batch.length));

    const urls = results.flatMap((r) =>
      r.status === 'fulfilled' && r.value ? [r.value] : [],
    );
    if (urls.length) onChange([...valueRef.current, ...urls]);
  };

  const remove = (i: number) => onChange(value.filter((_, idx) => idx !== i));

  return (
    <div className="flex flex-wrap gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {value.map((url, i) => (
        <div
          key={i}
          className="relative size-20 overflow-hidden rounded-lg border border-border bg-muted/30"
        >
          <img src={mediaUrl(url) ?? ''} alt="" className="size-full object-cover" />
          {!disabled && (
            <button
              type="button"
              onClick={() => remove(i)}
              className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
              aria-label={t('common.imageUpload.remove')}
            >
              <X className="size-3" />
            </button>
          )}
        </div>
      ))}

      {uploadingCount > 0 &&
        Array.from({ length: uploadingCount }).map((_, i) => (
          <div
            key={`up-${i}`}
            className="flex size-20 items-center justify-center rounded-lg border border-dashed bg-muted/30"
          >
            <Loader2 className="size-5 animate-spin text-primary" />
          </div>
        ))}

      {!disabled && !atMax && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={cn(
            'flex size-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted/40',
          )}
        >
          <ImageUp className="size-5" />
          <span className="text-[10px]">{t('common.actions.add')}</span>
        </button>
      )}
    </div>
  );
}
