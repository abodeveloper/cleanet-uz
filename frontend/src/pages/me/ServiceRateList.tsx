import { useState } from 'react';
import { ChevronDown, Tags } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn, formatMoney, formatNumber } from '@/lib/utils';
import { groupServiceRates, type CompensationPlan, type ServiceRateKind, type ServiceRateRowView } from '@/modules/payroll';

/** Xizmat tariflari: xodimning bo'limi ochiq, boshqa bo'limlarniki yig'ilgan (`groupServiceRates`). */
export function ServiceRateList({ plan }: { plan: CompensationPlan }) {
  const { t } = useTranslation();
  const rates = plan.serviceRates ?? [];
  const groups = groupServiceRates(rates, plan.rateLines);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!rates.length) return null;
  return (
    <div className="space-y-2.5 rounded-2xl bg-muted/25 px-3.5 py-3.5 ring-1 ring-border/40">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Tags className="size-3.5" strokeWidth={1.75} />
          </span>
          <p className="text-sm font-semibold">{t('myPay.serviceRatesTitle')}</p>
        </div>
        <span className="rounded-md bg-background/70 px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground ring-1 ring-border/50">
          {t('myPay.serviceRatesCount', { count: rates.length })}
        </span>
      </div>
      {groups.map((group) => {
        const shown = open[group.id] ?? group.own;
        const name = group.name ?? t('operations.workshop.lineNone');
        return (
          <section key={group.id}>
            {groups.length > 1 ? (
              <button
                type="button"
                aria-expanded={shown}
                onClick={() => setOpen({ ...open, [group.id]: !shown })}
                className="tap flex w-full items-center justify-between gap-3 rounded-lg bg-background/70 px-3 py-2.5 text-left ring-1 ring-border/50"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{name}</span>
                  <span className="block text-xs text-muted-foreground">{t(group.own ? 'myPay.ratesOwn' : 'myPay.ratesOther', { count: group.count })}</span>
                </span>
                <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', shown && 'rotate-180')} aria-hidden />
              </button>
            ) : null}
            {shown ? (
              <ul className="divide-y divide-border/60">
                {group.kinds.map((kind) => (
                  <Kind key={kind.key} kind={kind} inherits={plan.inheritRates !== false} />
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

const differs = (own: number, company: number | undefined) => company != null && company > 0 && Math.abs(own - company) > 0.001;

function Kind({ kind, inherits }: { kind: ServiceRateKind; inherits: boolean }) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const unit = serviceUnits[kind.unitType] ?? kind.unitType;
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <ServiceArt flat name={kind.title} kind={kind.itemKind} size={36} />
        <div className="min-w-0">
          <p className="wrap-break-word text-sm font-semibold">{kind.title}</p>
          <p className="text-xs text-muted-foreground">{t(kind.allSame ? 'myPay.ratesPerUnitAll' : 'myPay.ratesPerUnit', { unit })}</p>
        </div>
      </div>
      <ul className="mt-2 space-y-2 pl-12">
        {kind.rows.map((row) => (
          <Row key={row.key} row={row} label={kind.allSame ? null : row.variants.join('; ')} unit={unit} inherits={inherits} />
        ))}
      </ul>
    </li>
  );
}

function Row({ row, label, unit, inherits }: { row: ServiceRateRowView; label: string | null; unit: string; inherits: boolean }) {
  const { t } = useTranslation();
  const dual = row.packRate != null;
  const line = (value: number, company: number | undefined, job: string | null) => (
    <span className="block">
      {job ? <span className="text-muted-foreground">{job} </span> : null}
      <span className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(value)}</span>
      {!inherits && differs(value, company) ? (
        <span className="block text-xs text-muted-foreground">{t('compensationPlan.companyRateHint', { rate: formatNumber(company!), unit })}</span>
      ) : null}
    </span>
  );
  return (
    // Ikki tarifli qatorda telefonda nom tepada: yonma-yon turganda u bir so'zdan sinardi.
    <li className={cn('flex justify-between gap-x-3 gap-y-0.5 text-sm', dual && 'max-sm:flex-col')}>
      {label ? <span className="min-w-0 wrap-break-word">{label}</span> : null}
      <span className={cn('shrink-0 sm:ml-auto sm:text-right', !dual && 'ml-auto text-right')}>
        {line(row.rate, row.companyRate, dual ? t('washLines.job.wash') : null)}
        {dual ? line(row.packRate!, row.companyPackRate, t('washLines.job.pack')) : null}
      </span>
    </li>
  );
}
