import type { ComponentType } from 'react';
import { ArrowRight, Inbox as InboxIcon } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { InboxView } from '@/modules/order-requests';

const K = 'orderRequests.inbox';

/**
 * «Tablar nimani anglatadi?» (2026-11-21, rahbar: «tablar nimani anglatishini
 * tushunmayapmiz»). Har tab: nima KIRADI va operator u yerda nima QILADI.
 * Tab ustidagi izoh (hover) — shu matnning birinchi qismi.
 */
export function InboxTabsGuideDialog({
  open,
  views,
  icons,
  current,
  onClose,
}: {
  open: boolean;
  /** Korxonada ko'rinadigan tablar (AI bo'lmasa «AI gaplashyapti» yo'q). */
  views: readonly InboxView[];
  icons: Record<InboxView, ComponentType<{ className?: string }>>;
  current: InboxView;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(`${K}.tabGuide.title`)}</DialogTitle>
          <DialogDescription>{t(`${K}.tabGuide.intro`)}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ul className="grid gap-2">
            {views.map((v) => {
              const Icon = icons[v] ?? InboxIcon;
              const active = v === current;
              return (
                <li
                  key={v}
                  className={cn(
                    'flex gap-3 rounded-xl border p-3',
                    active
                      ? 'border-primary/40 bg-primary/[0.04] dark:bg-primary/10'
                      : 'border-border/70',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-lg',
                      active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold">{t(`${K}.view.${v}`)}</p>
                    <p className="text-sm text-foreground/80">{t(`${K}.tabGuide.${v}.what`)}</p>
                    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                      <ArrowRight className="mt-0.5 size-3 shrink-0" />
                      {t(`${K}.tabGuide.${v}.do`)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
