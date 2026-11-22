import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  PackageSearch,
  Printer,
  QrCode,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatDateValue } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import {
  itemMeasure,
  itemNameFromService,
  type IntakeCheckItem,
  type LabelCheck,
  type LabelChecklistItem,
} from '@/modules/item-labels';
import type { IntakeReviewState } from './use-intake-review';

/**
 * Buyum kartasi. Ranglar mavzu tokenlaridan: kamera oynasida (`dark`) ham,
 * qabul kartasida ham bir xil komponent.
 */
export function IntakeReviewCard({ state }: { state: IntakeReviewState }) {
  const { t } = useTranslation();
  const { review, busy, error } = state;
  if (!review) return null;

  const errorLine = error ? (
    <p className="flex items-start gap-1.5 text-sm text-red-600 dark:text-red-400">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      {error}
    </p>
  ) : null;
  const continueButton = (
    <Button type="button" className="h-11 flex-1" onClick={state.dismiss}>
      {t('itemLabels.review.continue')}
    </Button>
  );

  if (review.kind === 'mismatch') {
    const name = itemTitle(review.item, t);
    return (
      <Shell tone="warning" icon={TriangleAlert}>
        <div className="space-y-1">
          <p className="font-semibold">{t('itemLabels.review.mismatchTitle')}</p>
          <p className="text-sm text-muted-foreground">
            {review.reprinted
              ? t('itemLabels.review.reprintedHint', { id: review.item.shortId })
              : t('itemLabels.review.mismatchHint', { item: name, id: review.item.shortId })}
          </p>
        </div>
        {errorLine}
        <div className="flex gap-2">
          {review.reprinted ? (
            continueButton
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                className="h-11"
                disabled={busy}
                onClick={state.back}
              >
                <ArrowLeft />
                {t('itemLabels.review.back')}
              </Button>
              <Button
                type="button"
                className="h-11 flex-1"
                disabled={busy}
                onClick={() => void state.reprint()}
              >
                {busy ? <Loader2 className="animate-spin" /> : <Printer />}
                {t('itemLabels.review.reprint')}
              </Button>
            </>
          )}
        </div>
        {!review.reprinted ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full text-muted-foreground"
            disabled={busy}
            onClick={state.dismiss}
          >
            {t('itemLabels.review.skipForNow')}
          </Button>
        ) : null}
      </Shell>
    );
  }

  const result = review.result;
  if (result.status !== 'ok') {
    return <ScanStopCard result={result} onDismiss={state.dismiss} />;
  }

  return (
    <Shell tone="primary" icon={QrCode}>
      <ItemFacts item={result.item} />
      <p className="text-sm text-muted-foreground">{t('itemLabels.review.question')}</p>
      {errorLine}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-12"
          disabled={busy}
          onClick={() => void state.mismatch()}
        >
          <X />
          {t('itemLabels.review.mismatch')}
        </Button>
        <Button
          type="button"
          className="h-12 min-w-0 flex-1 text-base"
          disabled={busy}
          onClick={() => void state.confirm()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Check />}
          {t('itemLabels.review.confirm')}
        </Button>
      </div>
    </Shell>
  );
}

/**
 * Skaner TO'XTAGAN holat — qabulda ham, keyingi bosqichlarda ham bir xil:
 * boshqa buyurtma, boshqa buyum, allaqachon o'tgan, chiqib ketgan buyum.
 * Odam o'qib «Davom etish» bosmaguncha kamera yangi kod o'qimaydi.
 */
export function ScanStopCard({
  result,
  expectedShortId,
  onDismiss,
}: {
  result: Exclude<LabelCheck, { status: 'ok' }>;
  /** Bitta buyum amalida — qaysi buyum kutilgan edi. */
  expectedShortId?: string;
  onDismiss: () => void;
}) {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const continueButton = (
    <Button type="button" className="h-11 flex-1" onClick={onDismiss}>
      {t('itemLabels.review.continue')}
    </Button>
  );

  if (result.status === 'wrong_item') {
    return (
      <Shell tone="warning" icon={TriangleAlert}>
        <div className="space-y-1">
          <p className="font-semibold">{t('itemLabels.review.wrongItem')}</p>
          {expectedShortId ? (
            <p className="text-sm text-muted-foreground">
              {t('itemLabels.review.wrongItemHint', { id: expectedShortId })}
            </p>
          ) : null}
        </div>
        <ItemFacts item={result.item} />
        <div className="flex gap-2">{continueButton}</div>
      </Shell>
    );
  }

  if (result.status === 'other_order') {
    const number = result.otherOrder.orderNumber ?? '—';
    return (
      <Shell tone="warning" icon={PackageSearch}>
        <div className="space-y-1">
          <p className="font-semibold">{t('itemLabels.review.otherOrder', { number })}</p>
          <p className="text-sm text-muted-foreground">
            {result.awaitingIntake
              ? t('itemLabels.review.otherOrderHint', { number })
              : t('itemLabels.review.otherOrderInWork', {
                  number,
                  stage: t(`orderStatus.${result.itemStatus}`),
                })}
          </p>
        </div>
        <ItemFacts item={result.item} />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 flex-1"
            onClick={() => navigate(`/orders/${result.otherOrder.id}`)}
          >
            <ExternalLink />
            {t('itemLabels.review.openOrder', { number })}
          </Button>
          {continueButton}
        </div>
      </Shell>
    );
  }

  if (result.status === 'already') {
    return (
      <Shell tone="muted" icon={CheckCircle2}>
        <ItemFacts item={result.item} />
        <p className="text-sm text-muted-foreground">
          {t('itemLabels.review.already', {
            when: formatDateValue(result.scannedAt, locale, { withTime: true }),
          })}
        </p>
        <div className="flex gap-2">{continueButton}</div>
      </Shell>
    );
  }

  if (result.status === 'problem') {
    return (
      <Shell tone="danger" icon={TriangleAlert}>
        <ItemFacts item={result.item} />
        <p className="text-sm font-medium text-red-600 dark:text-red-400">{result.problem}</p>
        <div className="flex gap-2">{continueButton}</div>
      </Shell>
    );
  }

  return null;
}

/** «A7K2 qabul qilindi» — qaror berilgach bir necha soniya. */
export function IntakeAcceptedLine({ state }: { state: IntakeReviewState }) {
  const { t } = useTranslation();
  if (!state.accepted || state.review) return null;
  return (
    <p
      className="flex items-center justify-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400"
      aria-live="polite"
    >
      <CheckCircle2 className="size-4" />
      {t('itemLabels.review.accepted', { id: state.accepted })}
    </p>
  );
}

/**
 * Kamera oynasida: qaysi buyum qoldi. Odam stoldan qaysi gilamni izlashni
 * nomi va o'lchamidan taniydi; qolganlari tepada.
 */
export function IntakeRemainingList({ items }: { items: LabelChecklistItem[] }) {
  const { t } = useTranslation();
  // Yig'iq turadi: 10+ buyumli buyurtmada ochiq ro'yxat skaner ramkasini
  // yopib qo'yardi (foydalanuvchi ko'rsatgan). Kerak bo'lganda bir bosishda.
  const [open, setOpen] = useState(false);
  const left = items.filter((i) => !i.scanned).length;
  if (items.length < 2 || left === 0) return null;
  const sorted = [...items].sort((a, b) => Number(a.scanned) - Number(b.scanned));
  return (
    <div className="rounded-xl bg-white/5">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{t('itemLabels.review.remaining', { n: left })}</span>
        <ChevronDown
          className={cn('size-4 text-white/60 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <ul className="max-h-[35dvh] space-y-0.5 overflow-y-auto px-1 pb-2 text-sm">
          {sorted.map((item) => (
            <li
              key={item.id}
              className={cn(
                'flex items-center gap-2 rounded-lg px-2 py-1.5',
                item.scanned && 'text-white/45',
              )}
            >
              {item.scanned ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
              ) : (
                <span className="grid size-4 shrink-0 place-items-center">
                  <span className="size-2 rounded-full border border-white/60" />
                </span>
              )}
              <span className="shrink-0 font-semibold">№ {item.shortId}</span>
              <span className="min-w-0 truncate text-white/70">
                {[itemNameFromService(item.serviceName, item.itemName), itemMeasure(item, t)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function itemTitle(
  item: IntakeCheckItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  return (
    [itemNameFromService(item.serviceName, item.itemName), itemMeasure(item, t)].filter(Boolean).join(' · ') ||
    `№ ${item.shortId}`
  );
}

export function ItemFacts({ item }: { item: IntakeCheckItem }) {
  const { t } = useTranslation();
  const name = itemNameFromService(item.serviceName, item.itemName);
  const measure = itemMeasure(item, t);
  return (
    <div className="space-y-0.5">
      <p className="text-2xl font-bold tracking-tight">
        <span className="text-muted-foreground">№</span> {item.shortId}
      </p>
      {name || measure ? (
        <p className="text-base font-semibold">
          {name}
          {name && measure ? <span className="text-muted-foreground"> · </span> : null}
          {measure}
        </p>
      ) : null}
      {item.customerName ? (
        <p className="text-sm text-muted-foreground">
          {t('itemLabels.review.customer', { name: item.customerName })}
        </p>
      ) : null}
    </div>
  );
}

const TONE = {
  primary: 'bg-primary/10 text-primary',
  warning: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  danger: 'bg-red-500/15 text-red-600 dark:text-red-400',
  muted: 'bg-muted text-muted-foreground',
} as const;

export function Shell({
  tone,
  icon: Icon,
  children,
}: {
  tone: keyof typeof TONE;
  icon: typeof QrCode;
  children: React.ReactNode;
}) {
  return (
    // Belgi faqat sarlavha yonida, matn va tugmalar ostida TO'LIQ kenglikda:
    // tor kamera panelida tugmalar belgi ustunidan siqilib chetga chiqardi.
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-3 rounded-xl border bg-card p-4 text-card-foreground [&>*:nth-child(n+3)]:col-span-2">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', TONE[tone])}>
        <Icon className="size-5" />
      </span>
      {children}
    </div>
  );
}

/** Skanerlangan buyum — nomi va o'lchami bilan, «Bekor qilish» bir necha soniya. */
export function AcceptedRow({
  item,
  undone,
  busy,
  onUndo,
}: {
  item: IntakeCheckItem;
  undone: boolean;
  busy: boolean;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const facts = [itemNameFromService(item.serviceName, item.itemName), itemMeasure(item, t)]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5" aria-live="polite">
      <CheckCircle2
        className={undone ? 'size-5 shrink-0 text-white/50' : 'size-5 shrink-0 text-emerald-400'}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {undone
            ? t('itemLabels.review.undone', { id: item.shortId })
            : t('itemLabels.review.gateAccepted', { id: item.shortId })}
        </p>
        {facts && !undone ? <p className="truncate text-xs text-white/60">{facts}</p> : null}
      </div>
      {!undone ? (
        <button
          type="button"
          disabled={busy}
          onClick={onUndo}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-white/80 hover:bg-white/10 disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />}
          {t('itemLabels.review.undo')}
        </button>
      ) : null}
    </div>
  );
}
