import { useState } from 'react';
import { ArrowDownLeft, Clock, Gift, MessageSquare, Send, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { SmsBalanceKind, SmsBalanceOverview, SmsBalanceRow } from '@/modules/sms-balance';
import { smsCount } from './sms-verdict';

/** Birinchi ko'rinadigan qatorlar — tarix cho'zilib ketmasin. */
const PAGE = 10;

const KIND_ICON: Partial<Record<SmsBalanceKind, LucideIcon>> = {
  topup: ArrowDownLeft,
  gift: Gift,
  service: MessageSquare,
  spent: Send,
  held: Clock,
};

/**
 * SMS balansi harakatlari JADVALI (sana, nima, summa), 10 tadan. Rahbar
 * («SMS → Hisob», `summary={false}` — balans tepada) va super admin.
 *
 * Yig'indisi balansga teng (2026-12-23): buyurtma SMS'lari oyiga bitta qator
 * bo'lib turadi. Ilgari ular umuman yo'q edi — rahbar to'ldirgan pulining bir
 * qismi qayerga ketganini tarixdan topa olmasdi.
 */
export function SmsBalanceLedger({
  data,
  summary = true,
  campaignLinks = false,
}: {
  data: SmsBalanceOverview;
  /** `false` — faqat jadval: rahbarda balans va oy sarfi tepada alohida. */
  summary?: boolean;
  /** Xabarnoma qatori o'z hisobotiga havola (rahbar; super adminda sahifasi yo'q). */
  campaignLinks?: boolean;
}) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(PAGE);
  const rows = data.history.slice(0, shown);
  const left = data.history.length - rows.length;
  return (
    <div className="space-y-4">
      {summary ? (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <div>
            <p className="text-sm text-muted-foreground">{t('smsBalance.balance')}</p>
            <p className="text-3xl font-bold tracking-tight tabular-nums">{formatMoney(data.balance)}</p>
          </div>
          {data.serviceSmsPrice ? (
            <p className="pb-1 text-sm text-muted-foreground">
              {t('customerMessages.balance.enough', {
                count: formatNumber(smsCount(data.balance, data.serviceSmsPrice)),
              })}
            </p>
          ) : null}
        </div>
      ) : null}
      {data.history.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('smsBalance.empty')}</p>
      ) : (
        <>
          {/* Telefonda jadval emas, ro'yxat: ustunlar nomga 90px qoldirib, har
              qatorni besh-olti satrga cho'zardi. */}
          <ul className="divide-y divide-border/60 border-y border-border/60 sm:hidden">
            {rows.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-3">
                <LedgerWhat row={h} link={campaignLinks} withDate />
                <LedgerAmount row={h} className="ml-auto shrink-0 text-sm" />
              </li>
            ))}
          </ul>
          <div className="overflow-hidden rounded-lg ring-1 ring-border/60 max-sm:hidden">
            {/* Umumiy `.table-scroll table { min-width: 560px }` tor yon oynada
                summani ko'rinmas aylantirishga chiqarardi. */}
            <Table style={{ minWidth: 0 }}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('smsBalance.col.what')}</TableHead>
                  <TableHead>{t('smsBalance.col.date')}</TableHead>
                  <TableHead className="text-right">{t('smsBalance.col.amount')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="whitespace-normal">
                      <span className="flex items-center gap-3">
                        <LedgerWhat row={h} link={campaignLinks} />
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-normal text-sm text-muted-foreground">
                      <LedgerDate row={h} />
                    </TableCell>
                    <TableCell className="text-right">
                      <LedgerAmount row={h} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
      {left > 0 ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setShown((n) => n + PAGE * 2)}>
          {t('smsBalance.more', { count: left })}
        </Button>
      ) : data.historyTruncated ? (
        <p className="text-xs text-muted-foreground">{t('smsBalance.truncated')}</p>
      ) : null}
    </div>
  );
}

/** Oylik qatorning sanasi — oyning o'zi: oxirgi SMS vaqti chalg'itardi. */
function LedgerDate({ row: h }: { row: SmsBalanceRow }) {
  const { formatDateTime, formatMonth } = useFormatDate();
  return h.month
    ? formatMonth(Number(h.month.slice(0, 4)), Number(h.month.slice(5, 7)) - 1)
    : formatDateTime(h.at);
}

function LedgerWhat({ row: h, link, withDate = false }: { row: SmsBalanceRow; link: boolean; withDate?: boolean }) {
  const { t } = useTranslation();
  const held = h.kind === 'held';
  const Icon = KIND_ICON[h.kind] ?? SlidersHorizontal;
  const title = t(h.campaignId ? 'smsBalance.kinds.promo' : `smsBalance.kinds.${h.kind}`);
  let sub: string | null = h.campaignId ? null : h.note;
  if (held) sub = t('smsBalance.kindHints.held');
  else if (h.kind === 'service') sub = t('smsBalance.kindHints.service', { count: formatNumber(h.count ?? 0) });
  else if (h.kind === 'gift' && !h.note) sub = t('smsBalance.kindHints.gift');
  return (
    <>
      <span
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-lg',
          h.amount > 0
            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
            : held
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
              : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        {link && h.campaignId ? (
          <Link to={`/promo-sms/${h.campaignId}`} className="text-sm font-medium text-primary hover:underline">
            {title}
          </Link>
        ) : (
          <span className="text-sm font-medium">{title}</span>
        )}
        {sub ? <span className="block text-xs text-muted-foreground">{sub}</span> : null}
        {withDate ? (
          <span className="block text-xs text-muted-foreground">
            <LedgerDate row={h} />
          </span>
        ) : null}
      </span>
    </>
  );
}

/**
 * Ushlab turilgan pul hali yechilmagan — belgisiz, kulrang: «−» qo'yilsa,
 * tugagach yakuniy narx bilan farqi «qaytdi» deb o'qilardi.
 */
function LedgerAmount({ row: h, className }: { row: SmsBalanceRow; className?: string }) {
  const plus = h.amount > 0;
  const held = h.kind === 'held';
  return (
    <span
      className={cn(
        'whitespace-nowrap font-semibold tabular-nums',
        plus && 'text-emerald-700 dark:text-emerald-300',
        held && 'font-normal text-muted-foreground',
        className,
      )}
    >
      {held ? '' : plus ? '+' : '−'}
      {formatMoney(Math.abs(h.amount))}
    </span>
  );
}
