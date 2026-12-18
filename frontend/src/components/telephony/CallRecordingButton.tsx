import { lazy, Suspense, useState } from 'react';
import { Headphones, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { loadChunk } from '@/lib/load-chunk';

/**
 * To'lqin chizuvchi kutubxona (wavesurfer) alohida bo'lakka ajratiladi —
 * yozuvni faqat rahbar va faqat ochganda tinglaydi, qolganlar uni
 * yuklab olishi shart emas.
 */
const RecordingPlayer = lazy(() =>
  loadChunk(() => import('./RecordingPlayer')).then((m) => ({ default: m.RecordingPlayer })),
);

function PlayerFallback() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      {t('telephonyCalls.recording.loading')}
    </div>
  );
}

export function CallRecordingButton({
  callId,
  title,
  subtitle,
}: {
  callId: string;
  title: string;
  subtitle?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <Headphones className="size-3.5" />
        {t('telephonyCalls.recording.listen')}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {subtitle ? (
              <DialogDescription>{subtitle}</DialogDescription>
            ) : null}
          </DialogHeader>
          <DialogBody>
            {/* Faqat oyna ochilganda yuklaymiz; yopilganda pleyer yo'q
                qilinadi — ovoz fonda qolib ketmasin. */}
            {open ? (
              <Suspense fallback={<PlayerFallback />}>
                <RecordingPlayer callId={callId} />
              </Suspense>
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}
