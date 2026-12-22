import {
  CheckCircle2,
  Droplets,
  ListOrdered,
  LoaderCircle,
  PackageCheck,
  PackageOpen,
  Shirt,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type { QueueOrderProgressView } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

type ProgressTone = 'done' | 'active' | 'ready' | 'drying' | 'inWork' | 'upstream' | 'waiting';

type ProgressStatItem = {
  icon: LucideIcon;
  label: string;
  tone: ProgressTone;
  spin?: boolean;
};

/**
 * Sex kartasidagi buyurtma buyumlari progressi.
 *
 * Qadoqlovchida kutayotganlar ajratiladi: qadoqlashga tayyor vs hali yuvilmagan.
 */
export function OrderItemProgress({
  view,
  className,
}: {
  view: QueueOrderProgressView;
  className?: string;
}) {
  const { t } = useTranslation();
  const donePct = Math.round(view.doneRatio * 1000) / 10;
  const activePct =
    Math.round((view.progressedRatio - view.doneRatio) * 1000) / 10;

  const isWash = view.side === 'wash';
  const doneKey = isWash
    ? 'tasks.queue.orderProgressDoneWash'
    : 'tasks.queue.orderProgressDonePack';
  const activeKey = isWash
    ? 'tasks.queue.orderProgressActiveWash'
    : 'tasks.queue.orderProgressActivePack';

  // Qadoqlash: qadoqlandi = ✓, qadoqlanmoqda = PackageOpen,
  // tayyor = PackageCheck. Bir xil ikonka bo‘lmasin.
  const DoneIcon =
    !isWash || view.done > 0 ? CheckCircle2 : Droplets;
  const ActiveIcon = isWash ? LoaderCircle : PackageOpen;

  // Nol bo'lsa qator ochilmaydi: «0/4» tepada yozilgan.
  const stats: ProgressStatItem[] = view.done
    ? [
        {
          icon: DoneIcon,
          label: t(doneKey, { count: String(view.done) }),
          tone: 'done',
        },
      ]
    : [];
  if (view.active > 0) {
    stats.push({
      icon: ActiveIcon,
      label: t(activeKey, { count: String(view.active) }),
      tone: 'active',
      spin: isWash,
    });
  }

  if (isWash) {
    if (view.waiting > 0) {
      stats.push({
        icon: ListOrdered,
        label: t('tasks.queue.orderProgressWaitingWash', {
          count: String(view.waiting),
        }),
        tone: 'waiting',
      });
    }
  } else {
    if (view.ready > 0) {
      stats.push({
        icon: PackageCheck,
        label: t('tasks.queue.orderProgressReadyPack', {
          count: String(view.ready),
        }),
        tone: 'ready',
      });
    }
    if (view.drying > 0) {
      stats.push({
        icon: Wind,
        label: t('tasks.queue.orderProgressDrying', { count: String(view.drying) }),
        tone: 'drying',
      });
    }
    if (view.inWork > 0) {
      stats.push({
        icon: Shirt,
        label: t('tasks.queue.orderProgressInWork', { count: String(view.inWork) }),
        tone: 'inWork',
      });
    }
    if (view.upstream > 0) {
      stats.push({
        icon: Droplets,
        label: t('tasks.queue.orderProgressUpstreamPack', {
          count: String(view.upstream),
        }),
        tone: 'upstream',
      });
    }
  }

  return (
    <div
      className={cn(
        'min-w-0 rounded-xl border border-border/70 bg-muted/35 px-3 py-2.5 sm:px-3.5 sm:py-3',
        className,
      )}
      role="group"
      aria-label={t('tasks.queue.orderProgressTitle', {
        done: String(view.done),
        total: String(view.total),
      })}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-sm font-medium text-foreground/90">
          {t('tasks.queue.orderProgressHeading')}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
          {view.done}
          <span className="font-medium text-muted-foreground">
            /{view.total}
          </span>
        </span>
      </div>

      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-background/80 ring-1 ring-border/50"
        aria-hidden
      >
        <div className="flex h-full w-full">
          {donePct > 0 ? (
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${donePct}%` }}
            />
          ) : null}
          {activePct > 0 ? (
            <div
              className="h-full bg-primary/45 transition-[width]"
              style={{ width: `${activePct}%` }}
            />
          ) : null}
        </div>
      </div>

      {/* Mazmuniga qarab enlik: telefonda har son bitta to'liq qatorni egallab,
          ish ma'lumotini ekrandan pastga surardi (2026-12-22). */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {stats.map((stat) => (
          <ProgressStat key={stat.tone} {...stat} />
        ))}
      </div>
    </div>
  );
}

function ProgressStat({
  icon: Icon,
  label,
  tone,
  spin,
}: ProgressStatItem) {
  return (
    <span
      className={cn(
        'inline-flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium tabular-nums',
        tone === 'done' &&
          'border-emerald-300/80 bg-emerald-50 text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-400/12 dark:text-emerald-300',
        tone === 'active' &&
          'border-primary/35 bg-primary/15 text-primary dark:border-primary/40 dark:bg-primary/20',
        tone === 'ready' &&
          'border-sky-300/80 bg-sky-50 text-sky-900 dark:border-sky-800/50 dark:bg-sky-400/12 dark:text-sky-300',
        (tone === 'drying' || tone === 'inWork') &&
          'border-amber-300/70 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-400/12 dark:text-amber-300',
        (tone === 'waiting' || tone === 'upstream') &&
          'border-border bg-background text-muted-foreground',
      )}
    >
      <Icon
        className={cn('size-3.5 shrink-0', spin && 'animate-spin')}
        aria-hidden
      />
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}
