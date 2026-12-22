import { useState } from 'react';
import { ChevronDown, CircleCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { formatDayMonthLong } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { lateOrderText, lateReasonText, type LateReasonRow, type WorkshopWeek } from '@/modules/operations';
import { noonOf } from '../day-key';

const R = 'workshopWeek.reasons';
const keyOf = (r: LateReasonRow) => `${r.type}|${r.job}|${r.workName}`;
/** Bir sababda ko'p buyurtma bo'lsa qolgan sabablar pastga tushib ketmasin. */
const SHOWN = 8;

/** «Nega kechikdi»: sabab qatori bosilsa o'sha buyurtmalar ochiladi. */
export function LateReasonsCard({ data }: { data: WorkshopWeek }) {
  const { t, locale } = useTranslation();
  const { reasons } = data;
  const now = data.onTime.at(-1);
  const late = now ? now.total - now.onTime : 0;
  const date = (day: string | null) => (day ? formatDayMonthLong(noonOf(day), locale) : '');
  return (
    <section className="min-w-0 space-y-3">
      <h2 className="text-base font-semibold">{late ? t(`${R}.heading`, { count: late }) : t(`${R}.headingNone`)}</h2>
      <div className="overflow-hidden rounded-xl bg-card text-sm shadow-[var(--shadow-card)]">
        {!late ? (
          <p className="flex items-center gap-2.5 p-4 text-muted-foreground sm:px-5">
            <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
            {t(`${R}.none`)}
          </p>
        ) : reasons.ready ? (
          <Reasons key={data.week} rows={reasons.rows} />
        ) : (
          <div className="p-4 sm:px-5">
            <p className="font-semibold">
              {reasons.from ? t(`${R}.thinTitle`, { date: date(reasons.from) }) : t(`${R}.thinTitlePlain`)}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {reasons.since ? t(`${R}.thinText`, { date: date(reasons.since) }) : t(`${R}.thinTextPlain`)}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function Reasons({ rows }: { rows: LateReasonRow[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(rows[0] ? keyOf(rows[0]) : null);
  const [all, setAll] = useState(false);
  return (
    <ul className="divide-y divide-divider">
      {rows.map((row) => {
        const key = keyOf(row);
        const text = lateReasonText(row, t);
        const shown = all ? row.orders : row.orders.slice(0, SHOWN);
        return (
          <li key={key}>
            <button
              type="button"
              aria-expanded={open === key}
              onClick={() => {
                setOpen(open === key ? null : key);
                setAll(false);
              }}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 sm:gap-4 sm:px-5"
            >
              <span className="min-w-11 shrink-0 text-xl font-bold whitespace-nowrap tabular-nums">
                {t('workshopWeek.flow.count', { count: row.orders.length })}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{text.title}</span>
                <span className="block text-[13px] text-muted-foreground">{text.detail}</span>
              </span>
              <ChevronDown
                className={cn('size-4.5 shrink-0 text-muted-foreground transition-transform', open !== key && '-rotate-90')}
                aria-hidden
              />
            </button>
            {open === key ? (
              <ul className="divide-y divide-divider border-t border-divider bg-muted/40">
                {shown.map((o) => {
                  const line = lateOrderText(row, o, t);
                  return (
                    <li key={o.orderId}>
                      <Link
                        to={`/orders/${o.orderId}`}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-muted/60 sm:pr-5 sm:pl-20"
                      >
                        <span className="min-w-0">
                          <span className="block">
                            <span className="font-semibold">{t('workshopOverview.orderNumber', { number: o.orderNumber })}</span>, {o.customerName}
                          </span>
                          {line.item ? <span className="block text-[13px] text-muted-foreground">{line.item}</span> : null}
                        </span>
                        <span className="text-[13px] font-semibold text-red-700 dark:text-red-400">{line.late}</span>
                      </Link>
                    </li>
                  );
                })}
                {row.orders.length > shown.length ? (
                  <li>
                    <button type="button" onClick={() => setAll(true)} className="w-full px-4 py-3 font-medium hover:bg-muted/60">
                      {t(`${R}.more`, { count: row.orders.length - shown.length })}
                    </button>
                  </li>
                ) : null}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
