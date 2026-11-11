import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowRight,
  Check,
  ChevronDown,
  CircleDashed,
  ClipboardCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { InfoCallout } from '@/components/common';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  READINESS_HREF,
  readinessMissingNames,
  readinessMissingText,
  useReadiness,
  type ReadinessItem,
} from '@/modules/readiness';

const LEVEL_ORDER = { blocker: 0, review: 1, optional: 2 } as const;

/** Ko'rsatiladigan ismlar chegarasi — qolgani «+N». */
const MAX_CHIPS = 6;

type RowTone = 'done' | 'blocker' | 'review' | 'optional';

/**
 * Qator ohangi. Rang faqat IKONKA o'ramida va kichik belgida — butun qator
 * bo'yalmaydi: sahifada boshqa bo'yalgan bloklar bor, ular bilan diqqat
 * uchun kurashmasin (moliya sahifalaridagi vazmin karta uslubi).
 */
const TONE: Record<RowTone, { icon: LucideIcon; wrap: string }> = {
  done: {
    icon: Check,
    wrap: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
  },
  blocker: {
    icon: AlertOctagon,
    wrap: 'bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400',
  },
  review: {
    icon: CircleDashed,
    wrap: 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
  },
  optional: {
    icon: Sparkles,
    wrap: 'bg-muted text-muted-foreground',
  },
};

const toneOf = (item: ReadinessItem): RowTone =>
  item.done ? 'done' : item.level;

/**
 * Rahbarga korxonaning ISHGA TAYYORLIGI. Hammasi tayyor bo'lsa karta
 * butunlay yo'qoladi — doim turadigan banner shovqinga aylanardi.
 *
 * Nima sozlanganini BAZA aytadi: bandni yopadigan tugma yo'q, har bandda
 * yagona amal — «Sozlash» (tegishli sahifaga olib boradi).
 */
export function ReadinessCard() {
  const { t } = useTranslation();
  const { data, isError, error, refetch, isFetching } = useReadiness(true);
  const [showDone, setShowDone] = useState(false);

  // Xato — indamay yo'qolmaydi. Ilgari javob kelmasa karta umuman
  // chizilmasdi va productionda «Ishga tayyorlik» nega yo'qligini bilib
  // bo'lmadi: rahbar hech narsa sozlanmagan korxonani «tayyor» deb o'ylardi.
  if (isError) {
    const raw = error instanceof Error ? error.message : '';
    return (
      <InfoCallout
        tone="warning"
        title={t('readiness.loadFailed')}
      >
        <span className="block">
          {raw && raw !== 'READINESS_BAD_RESPONSE' ? raw : t('readiness.loadFailedHint')}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          {t('readiness.retry')}
        </Button>
      </InfoCallout>
    );
  }
  if (!data || data.done === data.total) return null;

  const items = [...data.items].sort(
    (a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level],
  );
  const counted = items.filter((i) => i.level !== 'optional');
  const pending = counted.filter((i) => !i.done);
  const optional = items.filter((i) => !i.done && i.level === 'optional');
  // Bajarilganlar — faqat progressga kiradiganlar: tepadagi «4 / 6» bilan
  // bir sanoq. Ixtiyoriylar ham qo'shilganda «4 / 6» ostida «Bajarilganlar
  // (6)» turib, bir kartada ikki xil son chiqardi.
  const done = counted.filter((i) => i.done);

  return (
    <Card>
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ClipboardCheck className="size-6" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-medium text-muted-foreground">
              {t('readiness.title')}
            </p>
            <p className="text-3xl font-bold tabular-nums tracking-tight">
              {data.done}
              <span className="text-muted-foreground/60"> / {data.total}</span>
            </p>
            <p className="text-sm text-muted-foreground">
              {data.blockersLeft > 0
                ? t('readiness.subtitleBlocked', { count: data.blockersLeft })
                : t('readiness.subtitle')}
            </p>
            {/* Har band — bitta bo'lak: qaysi biri qolgani bir qarashda. */}
            <div className="flex gap-1 pt-2" aria-hidden>
              {counted.map((item) => (
                <span
                  key={item.key}
                  className={cn(
                    'h-1.5 flex-1 rounded-full',
                    item.done
                      ? 'bg-primary'
                      : item.level === 'blocker'
                        ? 'bg-red-400/70 dark:bg-red-500/60'
                        : 'bg-muted-foreground/20',
                  )}
                />
              ))}
            </div>
          </div>
        </div>

        {pending.length > 0 && (
          <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
            {pending.map((item) => (
              <ReadinessRow key={item.key} item={item} />
            ))}
          </ul>
        )}

        {optional.length > 0 && (
          <div className="space-y-2">
            <p className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('readiness.level.optional')}
            </p>
            <ul className="divide-y divide-border/60 rounded-xl border border-dashed border-border/80">
              {optional.map((item) => (
                <ReadinessRow key={item.key} item={item} />
              ))}
            </ul>
          </div>
        )}

        {done.length > 0 && (
          <div className="space-y-2">
            <button
              type="button"
              aria-expanded={showDone}
              className="inline-flex items-center gap-1.5 rounded-md px-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
              onClick={() => setShowDone((v) => !v)}
            >
              <ChevronDown
                className={cn(
                  'size-4 transition-transform',
                  showDone && 'rotate-180',
                )}
              />
              {t('readiness.showDone', { count: done.length })}
            </button>
            {showDone && (
              <ul className="grid gap-x-6 gap-y-1.5 px-1 sm:grid-cols-2">
                {done.map((item) => (
                  <li
                    key={item.key}
                    className="flex items-center gap-2 text-sm text-muted-foreground"
                  >
                    <Check className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span className="truncate">
                      {t(`readiness.items.${item.key}.title`)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ReadinessRow({ item }: { item: ReadinessItem }) {
  const { t } = useTranslation();
  const tone = TONE[toneOf(item)];
  const Icon = tone.icon;
  const blocker = item.level === 'blocker';
  const chips = missingChips(item, t);
  // Chipsiz yetishmovchilik (aloqa maydoni, kassalar) — yorliqli jumla bilan.
  const note = chips.length ? null : readinessMissingText(item, t);

  return (
    <li className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            tone.wrap,
          )}
        >
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-semibold">
              {t(`readiness.items.${item.key}.title`)}
            </p>
            {blocker && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-950/40 dark:text-red-400">
                {t('readiness.level.blocker')}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {t(`readiness.items.${item.key}.hint`)}
          </p>
          {note && <p className="text-sm font-medium">{note}</p>}
          {chips.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {chips.map((chip) => (
                <span
                  key={chip}
                  className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium"
                >
                  {chip}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      <Button
        size="sm"
        // To'siq — asosiy amal; qolganlari shoshilinch emas.
        variant={blocker ? 'default' : 'outline'}
        className="w-full shrink-0 sm:w-auto"
        asChild
      >
        <Link to={READINESS_HREF[item.key]}>
          {t('readiness.actions.open')}
          <ArrowRight className="size-3.5" />
        </Link>
      </Button>
    </li>
  );
}

/**
 * Yetishmayotgan nomlar — alohida CHIP: vergul bilan sanalgan uzun qatorda
 * ism ko'zga ilinmasdi. Ko'p bo'lsa oxirida «+N».
 */
function missingChips(
  item: ReadinessItem,
  t: (key: string, params?: Record<string, string | number>) => string,
): string[] {
  // Aloqa maydoni va kassa — yolg'iz chip («manzil») nima ekanini aytmaydi,
  // ular «Kiritilmagan: …» jumlasi bilan chiqadi.
  if (item.key === 'profile' || item.key === 'opening_balance') return [];
  const names = readinessMissingNames(item, t);
  if (names.length <= MAX_CHIPS) return names;
  return [...names.slice(0, MAX_CHIPS), `+${names.length - MAX_CHIPS}`];
}
