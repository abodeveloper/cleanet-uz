import { useEffect, useMemo, useState } from 'react';
import { FileText, Loader2, Play, RotateCcw, Video } from 'lucide-react';
import Lightbox from 'yet-another-react-lightbox';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useTelegramMedia, type ChatMediaView } from '@/modules/order-requests';

const K = 'orderRequests.media';

/**
 * Mijoz botga yuborgan rasm, ovoz, video yoki fayl. Ilgari operator faqat
 * «rasm yubordi» degan yozuvni ko'rib, Telegram'ga o'tishi kerak edi.
 * Rasm darrov yuklanadi (u odatda savolning o'zi), qolgani — bosilganda.
 */
export function ChatMedia({
  requestId,
  messageId,
  media,
}: {
  requestId: string;
  messageId: string;
  media: ChatMediaView;
}) {
  const { t } = useTranslation();
  const [asked, setAsked] = useState(media.kind === 'photo');
  const [zoom, setZoom] = useState(false);
  const file = useTelegramMedia(requestId, messageId, asked && !media.tooBig);
  const url = useMemo(() => (file.data ? URL.createObjectURL(file.data) : null), [file.data]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  if (media.tooBig) {
    return <p className="mb-1 text-xs text-muted-foreground">{t(`${K}.tooBig`)}</p>;
  }
  if (file.isError) {
    return (
      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{t(`${K}.failed`)}</span>
        <Button size="sm" variant="outline" onClick={() => void file.refetch()}>
          <RotateCcw className="size-3.5" />
          {t(`${K}.retry`)}
        </Button>
      </div>
    );
  }
  if (url && media.kind === 'photo') {
    return (
      <>
        <button
          type="button"
          className="mb-1 block overflow-hidden rounded-xl"
          aria-label={t(`${K}.openPhoto`)}
          onClick={() => setZoom(true)}
        >
          <img
            src={url}
            alt={t(`${K}.photo`)}
            className="h-48 w-auto max-w-full object-cover"
          />
        </button>
        {zoom ? (
          <Lightbox
            open
            close={() => setZoom(false)}
            slides={[{ src: url, alt: t(`${K}.photo`) }]}
            render={{ buttonPrev: () => null, buttonNext: () => null }}
          />
        ) : null}
      </>
    );
  }
  if (url && media.kind === 'voice') {
    return <audio src={url} controls autoPlay className="mb-1 h-10 w-60 max-w-full" />;
  }
  if (url && media.kind === 'video') {
    return (
      <video
        src={url}
        controls
        autoPlay
        playsInline
        className="mb-1 max-h-64 max-w-full rounded-xl"
      />
    );
  }
  if (url) {
    return (
      <a
        href={url}
        download={media.name ?? 'fayl'}
        className="mb-1 inline-flex max-w-full items-center gap-1.5 text-sm font-medium underline underline-offset-2"
      >
        <FileText className="size-4 shrink-0" />
        <span className="min-w-0 break-all">{t(`${K}.save`)}</span>
      </a>
    );
  }
  if (media.kind === 'photo') {
    return (
      <div className="mb-1 flex h-48 w-40 max-w-full items-center justify-center rounded-xl bg-muted">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  const Icon = media.kind === 'voice' ? Play : media.kind === 'video' ? Video : FileText;
  return (
    <Button
      size="sm"
      variant="outline"
      className="mb-1 max-w-full"
      disabled={file.isFetching}
      onClick={() => setAsked(true)}
    >
      {file.isFetching ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
      <span className="min-w-0 truncate">
        {media.kind === 'document' && media.name ? media.name : t(`${K}.open.${media.kind}`)}
      </span>
    </Button>
  );
}
