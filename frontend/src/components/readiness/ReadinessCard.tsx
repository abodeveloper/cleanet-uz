import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  ClipboardCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { InfoCallout, SectionHeader } from '@/components/common';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  readinessHref,
  readinessMissingText,
  useReadiness,
  type ReadinessItem,
  type ReadinessLevel,
} from '@/modules/readiness';

const LEVEL_ORDER = { blocker: 0, review: 1, optional: 2 } as const;

/** Rang — faqat belgi o'ramida va yetishmayotgan narsaning yozuvida. */
const TONE: Record<ReadinessLevel, { icon: LucideIcon; wrap: string; text: string }> = {
  blocker: {
    icon: AlertOctagon,
    wrap: 'bg-red-500/10 text-red-600 dark:text-red-400',
    text: 'text-red-700 dark:text-red-400',
  },
  review: {
    icon: CircleDashed,
    wrap: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
    text: 'text-amber-800 dark:text-amber-400',
  },
  optional: {
    icon: Sparkles,
    wrap: 'bg-muted text-muted-foreground',
    text: 'text-muted-foreground',
  },
};

/** Ro'yxatning bo'laklari — karta va sozlamalardagi qator uchun bitta. */
function readinessParts(all: ReadinessItem[]) {
  const items = [...all].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const counted = items.filter((i) => i.level !== 'optional');
  // Bajarilganlar — faqat progressga kiradiganlar: chiziqdagi yashil bo'laklar
  // bilan bir sanoq, ixtiyoriylar qo'shilsa ikki xil son chiqardi.
  const done = counted.filter((i) => i.done);
  const pending = counted.filter((i) => !i.done);
  return {
    done,
    pending,
    optional: items.filter((i) => !i.done && i.level === 'optional'),
    blockers: pending.filter((i) => i.level === 'blocker'),
  };
}

/**
 * Bosh sahifadagi to'liq ro'yxat. Hammasi tayyor bo'lsa karta butunlay
 * yo'qoladi — doim turadigan banner shovqinga aylanardi.
 *
 * Nima sozlanganini BAZA aytadi: bandni yopadigan tugma yo'q, har qatorda
 * yagona amal — kerakli joyni ochish.
 */
export function ReadinessCard() {
  const { t } = useTranslation();
  const query = useReadiness(true);
  // Xato — indamay yo'qolmaydi. Ilgari javob kelmasa karta umuman
  // chizilmasdi va productionda «Ishga tayyorlik» nega yo'qligini bilib
  // bo'lmadi: rahbar hech narsa sozlanmagan korxonani «tayyor» deb o'ylardi.
  if (query.isError) return <ReadinessError query={query} />;
  const { data } = query;
  if (!data || data.done === data.total) return null;

  const { done, blockers, pending } = readinessParts(data.items);
  const missing = pending.length - blockers.length;
  // Chiziqdagi bo'laklar nimani bildirishi shu gapda: jami, tayyor, qolgani.
  const counts = { done: done.length, total: done.length + pending.length };
  return (
    <Card>
      <SectionHeader
        icon={ClipboardCheck}
        title={t('readiness.title')}
        description={
          blockers.length === 0
            ? t('readiness.summary.missing', { ...counts, count: missing })
            : missing === 0
              ? t('readiness.summary.blocked', { ...counts, count: blockers.length })
              : t('readiness.summary.both', { ...counts, count: blockers.length, missing })
        }
      >
        {/* Har band — bitta bo'lak: nechtasi qolgani bir qarashda. */}
        <div className="flex max-w-md gap-1" aria-hidden>
          {[...done, ...pending].map((item) => (
            <span
              key={item.key}
              className={cn(
                'h-1.5 flex-1 rounded-full',
                item.done
                  ? 'bg-primary'
                  : item.level === 'blocker'
                    ? 'bg-red-500'
                    : 'bg-muted-foreground/20',
              )}
            />
          ))}
        </div>
      </SectionHeader>
      <CardContent>
        <ReadinessList items={data.items} />
      </CardContent>
    </Card>
  );
}

/**
 * Sozlamalar tepasidagi BITTA qator: menyudagi qizil son shu yerga olib keladi.
 * To'liq karta bu yerda telefonda bir ekrandan oshib, sozlamaning o'zini
 * pastga surardi (egasi, 2026-12-23) — ro'yxat bosilganda ochiladi.
 */
export function ReadinessLine() {
  const { t } = useTranslation();
  const query = useReadiness(true);
  const [open, setOpen] = useState(false);
  if (query.isError) return <ReadinessError query={query} />;
  const { data } = query;
  if (!data || data.done === data.total) return null;

  const { blockers, pending } = readinessParts(data.items);
  const text =
    blockers.length === 1
      ? t(`readiness.line.${blockers[0].key}`)
      : blockers.length > 1
        ? t('readiness.line.blocked', { count: blockers.length })
        : t('readiness.line.missing', { count: pending.length });
  return (
    <div className="rounded-lg bg-card shadow-[var(--shadow-card)]">
      <div className="flex min-h-14 items-center gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-4">
        <span
          aria-hidden
          className={cn(
            'size-2.5 shrink-0 rounded-full',
            blockers.length > 0 ? 'bg-red-500' : 'bg-amber-500',
          )}
        />
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold max-sm:block">{t('readiness.title')}:</span> {text}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {t(open ? 'readiness.actions.collapse' : 'readiness.actions.expand')}
          <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </Button>
      </div>
      {open ? (
        <div className="border-t border-border/70 px-3 py-4 sm:px-4">
          {/* Yig'iladi: kerakli maydon ko'pincha shu sahifaning o'zida. */}
          <ReadinessList items={data.items} onNavigate={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

function ReadinessError({ query }: { query: ReturnType<typeof useReadiness> }) {
  const { t } = useTranslation();
  const raw = query.error instanceof Error ? query.error.message : '';
  return (
    <InfoCallout tone="warning" title={t('readiness.loadFailed')}>
      <span className="block">
        {raw && raw !== 'READINESS_BAD_RESPONSE' ? raw : t('readiness.loadFailedHint')}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-2"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {t('readiness.retry')}
      </Button>
    </InfoCallout>
  );
}

function ReadinessList({ items, onNavigate }: { items: ReadinessItem[]; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { pending, optional, done } = readinessParts(items);
  return (
    <>
      <ReadinessRows items={pending} onNavigate={onNavigate} />
      <div className="mt-3 divide-y divide-border/60 border-t border-border/60">
        {optional.length > 0 ? (
          <Fold
            label={
              // Bittasi qolsa nomi aytiladi: nima ekanini bilish uchun bosish shart emas.
              optional.length === 1
                ? t('readiness.showOptionalOne', { name: t(`readiness.items.${optional[0].key}.title`) })
                : t('readiness.showOptional', { count: optional.length })
            }
          >
            <ReadinessRows items={optional} onNavigate={onNavigate} className="pb-3" />
          </Fold>
        ) : null}
        {done.length > 0 ? (
          <Fold label={t('readiness.showDone', { count: done.length })}>
            <ul className="grid gap-x-6 gap-y-2 pb-3 pt-1 sm:grid-cols-2">
              {done.map((item) => (
                <li key={item.key} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  {t(`readiness.items.${item.key}.title`)}
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}
      </div>
    </>
  );
}

function Fold({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="last:-mb-2">
      <button
        type="button"
        aria-expanded={open}
        className="flex min-h-10 w-full items-center justify-between gap-3 rounded-md py-2 text-left text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
        onClick={() => setOpen(!open)}
      >
        {label}
        <ChevronDown className={cn('size-4 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>
      {open ? children : null}
    </div>
  );
}

/** Chiziq `li` da: havolaning o'zi yumaloq, chiziq uchlari qayrilib qolardi. */
function ReadinessRows({
  items,
  onNavigate,
  className,
}: {
  items: ReadinessItem[];
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <ul className={cn('divide-y divide-border/60', className)}>
      {items.map((item) => (
        <li key={item.key} className="[&:first-child>a]:pt-0">
          <ReadinessRow item={item} onNavigate={onNavigate} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Butun qator — bitta havola. Oqibati bitta qisqa gapda: busiz rahbar
 * nega kiritish kerakligini bilmay, keyinga surardi (egasi, 2027-01-02).
 */
function ReadinessRow({ item, onNavigate }: { item: ReadinessItem; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { icon: Icon, wrap, text } = TONE[item.level];
  const blocker = item.level === 'blocker';
  const missing = readinessMissingText(item, t);
  const noCashier = item.key === 'cashier';
  return (
    <Link
      to={readinessHref(item)}
      onClick={onNavigate}
      className={cn(
        'group flex items-center gap-3 rounded-md py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
        blocker && 'max-sm:flex-wrap',
      )}
    >
      <span className={cn('flex size-9 shrink-0 items-center justify-center self-start rounded-lg', wrap)}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-medium">
          {t(noCashier ? 'readiness.noCashier' : `readiness.items.${item.key}.title`)}
        </span>
        {item.level === 'review' ? (
          <span className="block break-words text-muted-foreground first-letter:uppercase">
            {missing ? <span className={text}>{missing}.</span> : null}{' '}
            <span className="max-sm:block">{t(`readiness.why.${item.key}`)}</span>
          </span>
        ) : missing ? (
          <span className={cn('block break-words first-letter:uppercase', text)}>{missing}</span>
        ) : null}
        {blocker ? (
          <span className={cn('block', missing ? 'text-muted-foreground' : text)}>
            {t(`readiness.why.${item.key}`)}
          </span>
        ) : item.level === 'optional' ? (
          <span className={cn('block', text)}>{t(`readiness.items.${item.key}.hint`)}</span>
        ) : null}
      </span>
      <span
        className={cn(
          buttonVariants({ variant: blocker ? 'default' : 'outline', size: 'sm' }),
          'shrink-0',
          // To'siq — asosiy amal, telefonda ham tugma; qolganlarida strelka.
          blocker ? 'max-sm:h-10 max-sm:w-full' : 'group-hover:bg-muted max-sm:hidden',
        )}
      >
        {t(
          noCashier
            ? 'readiness.actions.addCashier'
            : item.level === 'review'
              ? 'readiness.actions.enter'
              : 'readiness.actions.open',
        )}
        <ArrowRight className="size-3.5" />
      </span>
      {blocker ? null : (
        <ChevronRight className="size-5 shrink-0 text-muted-foreground sm:hidden" />
      )}
    </Link>
  );
}
