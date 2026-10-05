import { CompactEmpty } from '@/components/finance/CompactEmpty';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn, formatMoney } from '@/lib/utils';
import { describeMovement, type PlaceMovement } from '@/modules/money';

/**
 * Kassa harakatlari ro'yxati: nima bo'ldi, kim qildi, qancha va shundan
 * keyin kassada qancha qoldi. «Kassa tarixi» va «Kunlik yopish» BITTA
 * komponentni ishlatadi — ilgari yopishda beshta alohida tab (to'lovlar,
 * chiqimlar, xodimlar, o'tkazmalar, topshirilmagan) bor edi va kun
 * harakatini yig'ib ko'rish uchun hammasini birma-bir ochish kerak edi.
 * Karta ichida, yuqori chegarasi bilan chiziladi.
 */
export function PlaceMovementsList({ rows, empty }: { rows: PlaceMovement[]; empty: string }) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { expenseCategories } = useLabels();
  const describe = (m: PlaceMovement) =>
    describeMovement(m, t, {
      categoryLabel: (c) => expenseCategories.find((x) => x.value === c)?.label ?? c,
      formatDate,
    });

  if (!rows.length) {
    return (
      <div className="border-t border-border/60">
        <CompactEmpty icon={History} text={empty} />
      </div>
    );
  }
  return (
    <>
      {/* Telefonda besh ustun sig'maydi — ro'yxat. */}
      <ul className="divide-y divide-border/60 border-t border-border/60 sm:hidden">
        {rows.map((m) => {
          const d = describe(m);
          return (
            <li key={m.key} className="space-y-1 px-5 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium">{d.title}</p>
                <Amount value={m.amount} />
              </div>
              {d.lines.length ? <p className="text-xs text-muted-foreground">{d.lines.join(' · ')}</p> : null}
              <p className="flex justify-between gap-3 text-xs text-muted-foreground">
                <span>{[formatDateTime(m.at), m.actorName].filter(Boolean).join(' · ')}</span>
                <span className="tabular-nums">
                  {`${t('cashboxes.detail.col.balance')}: ${formatMoney(Number(m.balanceAfter))}`}
                </span>
              </p>
            </li>
          );
        })}
      </ul>
      <div className="hidden border-t border-border/60 sm:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('cashboxes.detail.col.date')}</TableHead>
              <TableHead>{t('cashboxes.detail.col.what')}</TableHead>
              <TableHead>{t('cashboxes.detail.col.who')}</TableHead>
              <TableHead className="text-right">{t('cashboxes.detail.col.amount')}</TableHead>
              <TableHead className="text-right">{t('cashboxes.detail.col.balance')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => {
              const d = describe(m);
              return (
                <TableRow key={m.key}>
                  <TableCell className="whitespace-nowrap align-top text-sm text-muted-foreground">
                    {formatDateTime(m.at)}
                  </TableCell>
                  <TableCell className="align-top">
                    <p className="text-sm font-medium">
                      {m.detail.orderId ? (
                        <Link to={`/orders/${m.detail.orderId}`} className="hover:underline">
                          {d.title}
                        </Link>
                      ) : (
                        d.title
                      )}
                    </p>
                    {d.lines.length ? <p className="text-xs text-muted-foreground">{d.lines.join(' · ')}</p> : null}
                  </TableCell>
                  <TableCell className="align-top text-sm">{m.actorName ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-right align-top">
                    <Amount value={m.amount} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right align-top text-sm tabular-nums text-muted-foreground">
                    {formatMoney(Number(m.balanceAfter))}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function Amount({ value }: { value: string }) {
  const n = Number(value);
  return (
    <span
      className={cn(
        'text-sm font-semibold tabular-nums',
        n > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400',
      )}
    >
      {`${n > 0 ? '+' : '−'}${formatMoney(Math.abs(n))}`}
    </span>
  );
}
