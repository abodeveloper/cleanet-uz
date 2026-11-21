import { useEffect, useRef } from 'react';
import { ArrowRight, Info, LogIn } from 'lucide-react';
import { InfoCallout } from '@/components/common';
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
import type { BoardColumn } from '@/modules/order-requests';
import { STAGE_DOT } from '@/modules/order-requests/utils/lead-steps';

const K = 'orderRequests.inbox.guide';
const COL = 'orderRequests.inbox.board.col';

/**
 * Har bosqich: bu yerga NIMA tushadi va keyin QAYERGA o'tadi. Kalitlar
 * `orderRequests.inbox.guide.<stage>_in<N>` / `_out<N>` / `_note`.
 * Ro'yxat qoidaga mos (`leadStage`, `CallStartDialog`, natija oynasi).
 */
const STAGES: {
  key: BoardColumn;
  ins: string[];
  outs: string[];
  note?: string;
  noteDays?: boolean;
}[] = [
  { key: 'new', ins: ['new_in1', 'new_in2', 'new_in3'], outs: ['new_out'], note: 'new_note' },
  { key: 'ai', ins: ['ai_in1'], outs: ['ai_out'] },
  {
    key: 'working',
    ins: ['working_in1', 'working_in2', 'working_in3'],
    outs: ['working_out1', 'working_out2', 'working_out3'],
  },
  { key: 'later', ins: ['later_in1'], outs: ['later_out'] },
  { key: 'converted', ins: ['converted_in1'], outs: [], note: 'converted_note', noteDays: true },
  { key: 'lost', ins: ['lost_in1', 'lost_in2', 'lost_in3'], outs: [], note: 'lost_note', noteDays: true },
];

/**
 * «Bosqichlar qanday ishlaydi?» (2026-11-21, rahbar: «tushuntiradigan,
 * bossa modalda hamma narsani tushuntirib o'tadigan»). Doska tepasidagi
 * tugma yoki ustun sarlavhasidagi (i) bilan ochiladi; ustundan ochilsa
 * o'sha bosqich belgilanib, ko'rinadigan joyga suriladi.
 */
export function BoardGuideDialog({
  open,
  focus,
  days,
  onClose,
}: {
  open: boolean;
  focus: BoardColumn | null;
  days: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const refs = useRef<Partial<Record<BoardColumn, HTMLElement | null>>>({});
  useEffect(() => {
    if (!open || !focus) return;
    const id = window.setTimeout(
      () => refs.current[focus]?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      120,
    );
    return () => window.clearTimeout(id);
  }, [open, focus]);

  return (
    <Dialog open={open} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t(`${K}.title`)}</DialogTitle>
          <DialogDescription>{t(`${K}.intro`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {/* Yo'l: asosiy zanjir bir qatorda, oxiri ikkiga ayriladi. */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-muted/50 p-3 text-xs font-medium">
            {(['new', 'working', 'later'] as const).map((k) => (
              <span key={k} className="flex items-center gap-1.5">
                <StagePill k={k} label={t(`${COL}.${k}`)} />
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </span>
            ))}
            <span className="flex flex-col gap-1">
              <StagePill k="converted" label={t(`${COL}.converted`)} />
              <StagePill k="lost" label={t(`${COL}.lost`)} />
            </span>
          </div>

          <ol className="grid gap-2.5">
            {STAGES.map((s) => (
              <li
                key={s.key}
                ref={(el) => {
                  refs.current[s.key] = el;
                }}
                className={cn(
                  'grid gap-2.5 rounded-xl border p-3.5 transition-colors',
                  focus === s.key
                    ? 'border-primary/40 bg-primary/[0.04] dark:bg-primary/10'
                    : 'border-border/70',
                )}
              >
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <span className={cn('size-2.5 rounded-full', STAGE_DOT[s.key])} />
                  {t(`${COL}.${s.key}`)}
                </h3>
                <div className="grid items-start gap-3 sm:grid-cols-2">
                  <div className="grid content-start gap-1.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <LogIn className="size-3.5" />
                      {t(`${K}.inLabel`)}
                    </p>
                    <ul className="grid gap-1 text-sm">
                      {s.ins.map((k) => (
                        <li key={k} className="flex gap-2">
                          <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground/60" />
                          {t(`${K}.${k}`)}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {s.outs.length ? (
                    <div className="grid content-start gap-1.5">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <ArrowRight className="size-3.5" />
                        {t(`${K}.outLabel`)}
                      </p>
                      <ul className="grid gap-1 text-sm">
                        {s.outs.map((k) => (
                          <li key={k} className="flex gap-2">
                            <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground/60" />
                            {t(`${K}.${k}`)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
                {s.note ? (
                  s.noteDays ? (
                    <p className="text-xs text-muted-foreground">{t(`${K}.${s.note}`, { days })}</p>
                  ) : (
                    <InfoCallout tone="info">{t(`${K}.${s.note}`)}</InfoCallout>
                  )
                ) : null}
              </li>
            ))}
          </ol>
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {t(`${K}.rate`, { days })}
          </p>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function StagePill({ k, label }: { k: BoardColumn; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-2.5 py-1 shadow-sm">
      <span className={cn('size-1.5 rounded-full', STAGE_DOT[k])} />
      {label}
    </span>
  );
}
