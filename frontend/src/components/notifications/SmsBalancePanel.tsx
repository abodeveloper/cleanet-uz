import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Clock } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { SmsBalanceOverview } from '@/modules/sms-balance';

/** Birinchi ko'rinadigan qatorlar — tarix cho'zilib ketmasin. */
const PAGE = 10;

/**
 * SMS balansi — to'lovlar sahifasida (2026-12-05, egasi: «pul va to'lovlar
 * sozlama oynasiga tiqilmasin»): tepada qoldiq va nechta SMS'ga yetishi,
 * ostida harakatlar JADVALI (sana · nima · summa), 10 tadan ko'rsatiladi.
 * Rahbar («Sozlamalar → To'lovlar», `summary={false}` — balans tepada) va super admin («Obuna va to'lovlar»).
 */
export function SmsBalanceLedger({
  data,
  summary = true,
}: {
  data: SmsBalanceOverview;
  /** `false` — faqat jadval: rahbarning «To'lovlar» ida balans va oy sarfi tepada alohida. */
  summary?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [shown, setShown] = useState(PAGE);
  const count =
    data.serviceSmsPrice && data.serviceSmsPrice > 0
      ? Math.max(0, Math.floor(data.balance / data.serviceSmsPrice))
      : null;
  const rows = data.history.slice(0, shown);
  return (
    <div className="space-y-4">
      {summary ? (
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <p className="text-sm text-muted-foreground">{t('smsBalance.balance')}</p>
          <p className="text-3xl font-bold tracking-tight tabular-nums">{formatMoney(data.balance)}</p>
        </div>
        {count !== null ? (
          <p className="pb-1 text-sm text-muted-foreground">
            {t('customerMessages.balance.enough', { count: formatNumber(count) })}
          </p>
        ) : null}
      </div>
      ) : null}
      {/* Balansdan to'langan xizmat SMS'lari tarixga alohida yozilmaydi — oy yig'indisi. */}
      {summary && data.serviceThisMonth?.count ? (
        <p className="text-sm text-muted-foreground">
          {t('smsBalance.serviceThisMonth', {
            count: data.serviceThisMonth.count,
            sum: formatMoney(data.serviceThisMonth.spent),
          })}
        </p>
      ) : null}
      {data.history.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('smsBalance.empty')}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg ring-1 ring-border/60">
          {/* Umumiy `.table-scroll table { min-width: 560px }` tor yon oynada
              summa ustunini ko'rinmas aylantirishga chiqarardi — bu jadval uch
              ustun, sig'adi. */}
          <Table style={{ minWidth: 0 }}>
            <TableHeader>
              <TableRow>
                <TableHead className="max-sm:hidden">{t('smsBalance.col.date')}</TableHead>
                <TableHead>{t('smsBalance.col.what')}</TableHead>
                <TableHead className="text-right">{t('smsBalance.col.amount')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((h) => {
                const plus = h.amount > 0;
                // Ushlab turilgan pul hali yechilmagan — belgisiz, kulrang: «−» qo'yilsa,
                // tugagach yakuniy narx bilan farqi «qaytdi» deb o'qilardi.
                const held = h.kind === 'held';
                const Icon = held ? Clock : plus ? ArrowDownLeft : ArrowUpRight;
                return (
                  <TableRow key={h.id}>
                    {/* Sana ikki qatorga tushishi mumkin: tor yon oynada bir qatorli
                        sana summani o'ngdan qirqib yuborardi («+20…»). */}
                    <TableCell className="whitespace-normal text-sm text-muted-foreground max-sm:hidden">
                      {formatDateTime(h.at)}
                    </TableCell>
                    <TableCell className="text-sm max-sm:pr-0">
                      <span className="flex items-center gap-2">
                        <Icon
                          className={cn('size-4 shrink-0', plus ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground')}
                          aria-hidden
                        />
                        <span className="min-w-0">
                          <span className="font-medium">{t(`smsBalance.kinds.${h.kind}`)}</span>
                          {h.note ? <span className="text-muted-foreground">, {h.note}</span> : null}
                          {/* «Sovg'a» so'zi Bonus dasturida mijoz sovg'asi ham — bu Cleanet'niki ekanini aytadi. */}
                          {!h.note && h.kind === 'gift' ? (
                            <span className="block text-xs text-muted-foreground">{t('smsBalance.kindHints.gift')}</span>
                          ) : null}
                          {held ? (
                            <span className="block text-xs text-muted-foreground">{t('smsBalance.kindHints.held')}</span>
                          ) : null}
                          {/* Telefonda sana alohida ustunda to'rt qatorga siqilardi. */}
                          <span className="block text-xs text-muted-foreground sm:hidden">{formatDateTime(h.at)}</span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell
                      className={cn(
                        'whitespace-nowrap text-right font-semibold tabular-nums',
                        plus ? 'text-emerald-700 dark:text-emerald-300' : undefined,
                        held && 'font-normal text-muted-foreground',
                      )}
                    >
                      {held ? '' : plus ? '+' : '−'}
                      {formatMoney(Math.abs(h.amount))}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {data.history.length > shown ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setShown((n) => n + PAGE * 2)}>
          {t('smsBalance.more', { count: data.history.length - shown })}
        </Button>
      ) : null}
    </div>
  );
}
