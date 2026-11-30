import { useState } from 'react';
import { ChevronDown, History } from 'lucide-react';
import { cn, formatMoney } from '@/lib/utils';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  describeRateChanges,
  type BaseRateChange,
  type BaseRateHistoryRow,
  type BaseRateState,
} from '@/modules/payroll';
import { RateChangeLine } from '@/components/payroll/RateChangeLine';
import { todayIso } from '@/modules/payroll/open-period';

/**
 * «Tarif qachon va NIMADAN NIMAGA o'zgardi» — tarif kartasining ichida.
 *
 * Ilgari bu ma'lumot faqat rahbarning TAHRIR OYNASIDA bor edi va u yerda
 * ham xom ro'yxat («Kunlik 100 000 · 24.09.2026») bo'lib turardi: maosh
 * TURI o'zgargani ham, yangi tarif qaysi kundan ishlashi ham hech
 * qayerda aytilmasdi. Foydalanuvchi buni «o'zgardi, lekin qanaqa qilib
 * o'zgargani haqida hech narsa yo'q» deb ko'rsatgan.
 *
 * Yig'iladi va SAHIFANING O'ZIDA ochiladi — oyna emas (docs/agents/payroll/employment-wage.md:
 * «Tafsilot sahifaning o'zida»). Yopiq holda eng oxirgi o'zgarish
 * sarlavhada turadi, ya'ni ochmasdan ham javob ko'rinadi.
 */
export function BaseRateHistoryBlock({
  rows,
  className,
}: {
  rows: BaseRateHistoryRow[] | null | undefined;
  className?: string;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const [open, setOpen] = useState(false);

  const changes = describeRateChanges(rows);
  // Faqat «boshidan beri» yozuvi bo'lsa ko'rsatadigan TARIX yo'q: hech
  // narsa o'zgarmagan, blok esa bo'sh ro'yxat bo'lib turardi.
  // TARIX — faqat boshlangan o'zgarishlar. Kelajakdagisi «Oxirgi
  // o'zgarish — 28 sentabrdan» bo'lib, hali bo'lmagan narsani o'tgan
  // qilib ko'rsatardi; u alohida blokda (`UpcomingPlanChange`).
  const todayKey = todayIso();
  const real = changes.filter((c) => !c.initial && c.effectiveFrom <= todayKey);
  if (real.length === 0) return null;

  const latest = real[0]!;

  return (
    <div
      className={cn(
        'rounded-2xl bg-muted/25 ring-1 ring-border/40',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left"
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <History className="size-3.5" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t('compensationPlan.history.title')}
          </span>
          {/* Yopiq holda ham javob ko'rinsin: oxirgi o'zgarish qachondan. */}
          <span className="mt-0.5 block wrap-break-word text-xs leading-snug text-foreground">
            {t('compensationPlan.history.latest', {
              date: formatDateAbsolute(latest.effectiveFrom),
            })}
          </span>
        </span>
        <span className="shrink-0 rounded-md bg-background/70 px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground ring-1 ring-border/50">
          {real.length}
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>

      {open ? (
        <ul className="divide-y divide-border/40 border-t border-border/40 px-3.5">
          {real.map((change) => (
            <ChangeRow key={change.id} change={change} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function stateLabel(
  state: BaseRateState,
  t: (k: string) => string,
): string {
  if (state.wageType === 'none') return t('compensationPlan.history.workOnly');
  return `${stateKindLabel(state, t)} ${formatMoney(state.amount)}`;
}

function ChangeRow({ change }: { change: BaseRateChange }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();

  // Meta qismlari — bo'sh bo'lgani TUSHIB QOLADI, aks holda qatorda
  // osilgan «·» qolardi.
  const meta = [change.byName, change.note]
    .filter((v): v is string => !!v && v.trim().length > 0)
    .join(' · ');
  // Farq faqat bir xil TURDA ma'noli (oylik → oylik); tur almashsa
  // «kunlik 100 000 → oylik 2 000 000» ni solishtirib bo'lmaydi.
  const sameKind = change.from && change.from.wageType === change.to.wageType;
  const delta =
    sameKind && change.from!.amount !== change.to.amount
      ? {
          up: change.to.amount > change.from!.amount,
          text: formatMoney(Math.abs(change.to.amount - change.from!.amount)),
        }
      : null;

  return (
    <li className="py-3">
      <RateChangeLine
        label={
          sameKind
            ? stateKindLabel(change.to, t)
            : t('compensationPlan.history.typeChanged')
        }
        from={change.from ? (sameKind ? stateAmount(change.from, t) : stateLabel(change.from, t)) : null}
        to={sameKind ? stateAmount(change.to, t) : stateLabel(change.to, t)}
        delta={delta}
        date={t('compensationPlan.history.since', {
          date: formatDateAbsolute(change.effectiveFrom),
        })}
        meta={meta || null}
      />
    </li>
  );
}

function stateKindLabel(state: BaseRateState, t: (k: string) => string): string {
  if (state.wageType === 'none') return t('compensationPlan.history.workOnly');
  if (state.wageType === 'daily_fixed') return t('compensationPlan.history.dailyFixed');
  return state.wageType === 'daily'
    ? t('compensationPlan.history.daily')
    : t('compensationPlan.history.monthly');
}

function stateAmount(state: BaseRateState, t: (k: string) => string): string {
  return state.wageType === 'none' ? t('compensationPlan.history.workOnly') : formatMoney(state.amount);
}
