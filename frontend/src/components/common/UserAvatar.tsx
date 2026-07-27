import { useState } from 'react';
import Lightbox from 'yet-another-react-lightbox';
import { Eye } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';

interface UserAvatarProps {
  avatarUrl?: string | null;
  fullName: string;
  className?: string;
  fallbackClassName?: string;
  /** Rasm bo'lsa, bosilganda katta ko'rinishda ochiladi */
  previewable?: boolean;
  previewLabel?: string;
}

export function UserAvatar({
  avatarUrl,
  fullName,
  className,
  fallbackClassName,
  previewable = false,
  previewLabel,
}: UserAvatarProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const initials = fullName?.charAt(0)?.toUpperCase() ?? '?';
  const src = mediaUrl(avatarUrl);
  const canPreview = previewable && !!src;
  const previewIconClass = className?.includes('size-16')
    ? 'size-5'
    : className?.includes('size-10') || className?.includes('size-9')
      ? 'size-4'
      : 'size-3.5';

  const avatar = (
    <Avatar className={className}>
      {src && <AvatarImage key={src} src={src} alt={fullName} />}
      <AvatarFallback className={fallbackClassName}>{initials}</AvatarFallback>
    </Avatar>
  );

  if (!canPreview) {
    return avatar;
  }

  return (
    <>
      <button
        type="button"
        className={cn(
          'group relative shrink-0 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className?.includes('size-') ? '' : 'inline-flex',
        )}
        onClick={(event) => {
          event.stopPropagation();
          setPreviewOpen(true);
        }}
        aria-label={previewLabel ?? fullName}
      >
        {avatar}
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          aria-hidden
        >
          <Eye className={cn('text-white drop-shadow-sm', previewIconClass)} />
        </span>
      </button>

      <Lightbox
        open={previewOpen}
        close={() => setPreviewOpen(false)}
        slides={[{ src, alt: fullName }]}
        render={{
          buttonPrev: () => null,
          buttonNext: () => null,
        }}
      />
    </>
  );
}
