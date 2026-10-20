import { useRef, useState, type DragEvent } from 'react';
import { ImageUp, Loader2, Eye, RefreshCw, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { mediaUrl } from '@/lib/media-url';
import { useTranslation } from '@/i18n';

interface ImageUploadProps {
  /** Yuklangan rasm URL (nisbiy yoki to'liq). */
  value?: string | null;
  onFileSelected: (file: File) => void;
  onRemove: () => void;
  isUploading?: boolean;
  disabled?: boolean;
  accept?: string;
  /** Bo'sh holatdagi qo'shimcha izoh (format/hajm). */
  hint?: string;
  /** Kichik dropzone — tender qatoridagi ixtiyoriy chek uchun. */
  compact?: boolean;
  /** Kvadrat katak — yonma-yon turgan rasmlar (oldin / keyin) bir xil o'lchamda. */
  square?: boolean;
  className?: string;
}

export function ImageUpload({
  value,
  onFileSelected,
  onRemove,
  isUploading = false,
  disabled = false,
  accept = 'image/*',
  hint,
  compact = false,
  square = false,
  className,
}: ImageUploadProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const src = mediaUrl(value);
  const pick = () => {
    if (!disabled && !isUploading) inputRef.current?.click();
  };

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file && file.type.startsWith('image/')) onFileSelected(file);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (disabled || isUploading) return;
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className={className}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {src ? (
        // `@container`: tor katakda tugma yozuvlari sig'maydi va qirqilardi —
        // u yerda faqat ikonka qoladi (nomi `title` da).
        <div className="@container relative overflow-hidden rounded-xl border border-border bg-muted/30">
          <img
            src={src}
            alt="upload"
            className={cn(
              'w-full',
              square ? 'aspect-square object-cover' : 'max-h-52 object-contain',
            )}
          />
          {/* Doimiy ko'rinadigan amallar paneli (mobil uchun ham) */}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1.5 bg-gradient-to-t from-black/60 to-transparent p-2">
            <OverlayAction
              icon={<Eye className="size-4" />}
              label={t('common.imageUpload.view')}
              onClick={() => window.open(src, '_blank', 'noopener')}
            />
            {!disabled && (
              <>
                <OverlayAction
                  icon={<RefreshCw className="size-4" />}
                  label={t('common.imageUpload.replace')}
                  onClick={pick}
                />
                <OverlayAction
                  icon={<Trash2 className="size-4" />}
                  label={t('common.imageUpload.remove')}
                  onClick={onRemove}
                  danger
                />
              </>
            )}
          </div>
          {isUploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/70">
              <Loader2 className="size-6 animate-spin text-primary" />
            </div>
          )}
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={pick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              pick();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !isUploading) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
          className={cn(
            'flex cursor-pointer items-center justify-center text-center transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            compact
              ? 'flex-row gap-2 rounded-md border border-dashed px-3 py-2'
              : 'flex-col gap-2 rounded-xl border-2 border-dashed px-6 py-8',
            square && !compact && 'aspect-square px-4 py-4',
            dragActive
              ? 'border-primary bg-primary/5'
              : 'border-border hover:border-primary/50 hover:bg-muted/40',
            (disabled || isUploading) && 'pointer-events-none opacity-60',
          )}
        >
          <div
            className={cn(
              'flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary',
              compact ? 'size-8' : 'size-11',
            )}
          >
            {isUploading ? (
              <Loader2 className={cn(compact ? 'size-4' : 'size-5', 'animate-spin')} />
            ) : (
              <ImageUp className={compact ? 'size-4' : 'size-5'} />
            )}
          </div>
          <div className={cn(compact && 'min-w-0 text-left')}>
            <p
              className={cn(
                'font-medium text-foreground',
                compact ? 'text-xs' : 'text-sm',
              )}
            >
              {isUploading
                ? t('common.imageUpload.uploading')
                : t('common.imageUpload.upload')}
            </p>
            {!compact || hint ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {hint ?? t('common.imageUpload.hint')}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

function OverlayAction({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md bg-white/95 px-2 py-1.5 text-xs font-medium text-gray-800 shadow-sm transition-colors hover:bg-white @sm:px-2.5',
        danger && 'text-red-600 hover:text-red-700',
      )}
    >
      {icon}
      <span className="hidden @sm:inline">{label}</span>
    </button>
  );
}
