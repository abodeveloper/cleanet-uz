import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, HandCoins, UsersRound, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { RecordEmployeePaymentDialog } from '@/components/finance/RecordEmployeePaymentDialog';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { usePayday, type PaydayRow } from '@/modules/payroll';
import { formatMoney } from '@/lib/utils';
import { roleToneClass } from '@/lib/role-tone';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

/**
 * «Bugun to'lanadi» — kassirning kunlik ish joyi.
 *
 * Bu sahifa HECH NARSA hisoblamaydi va davrni yopishni ham talab
 * qilmaydi: qoldiq allaqachon jonli (`pending`), ro'yxatni esa xodimning
 * TO'LOV RITMI tuzadi. Kassirning yagona amali — «Berdim».
 *
 * Nega `/payroll` ichida alohida sahifa: `/payroll` — davrni YOPISH
 * ekrani (buxgalteriya amali, odatda rahbarda), `/payroll/accounts` esa
 * REGISTR — hamma xodim, hamma qoldiq. Kassirning kundalik savoli
 * ikkalasida ham ko'milib ketardi. Bu — `/orders` (registr) va `/tasks`
 * (ish joyi) ajratmasi bilan bir xil mantiq.
 */
export function PaydayPage() {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const { formatDateAbsolute } = useFormatDate();
  const { data, isLoading } = usePayday();
  const [payRow, setPayRow] = useState<PaydayRow | null>(null);

  const rows = data?.rows ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('payday.title')}
        description={
          data
            ? t('payday.description', { date: formatDateAbsolute(data.date) })
            : t('payday.descriptionLoading')
        }
        icon={CalendarClock}
      />

      <div className="flex gap-3 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-3 text-sm text-sky-950 dark:text-sky-100">
        <Wallet className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium leading-snug">{t('payday.hintTitle')}</p>
          <p className="text-xs leading-relaxed opacity-90">
            {t('payday.hintBody')}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FinanceSummaryCard
          icon={UsersRound}
          label={t('payday.dueCount')}
          value={String(data?.dueCount ?? 0)}
          tone="blue"
        />
        <FinanceSummaryCard
          icon={HandCoins}
          label={t('payday.total')}
          value={formatMoney(data?.total ?? 0)}
          tone="amber"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--shadow-card)]">
        {isLoading ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {t('common.loading')}
          </p>
        ) : rows.length === 0 ? (
          // Bo'sh holat «xato» emas: bugun hech kimning ritmi kelmagan.
          // Registrga havola beriladi — jadvaldan tashqari to'lov (xodim
          // o'zi so'rab kelsa) har doim mumkin.
          <div className="space-y-3 px-4 py-10 text-center">
            <p className="text-sm font-medium">{t('payday.emptyTitle')}</p>
            <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
              {t('payday.emptyBody')}
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/payroll/accounts">{t('payday.openAccounts')}</Link>
            </Button>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('payroll.table.worker')}</TableHead>
                <TableHead>{t('payroll.table.role')}</TableHead>
                <TableHead>{t('compensationPlan.payoutRhythm')}</TableHead>
                <TableHead className="text-right">
                  {t('payday.amount')}
                </TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.workerId}>
                  <TableCell className="font-medium">
                    <Link
                      to={`/payroll/accounts/${r.workerId}`}
                      className="hover:underline"
                    >
                      {r.workerName}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${roleToneClass(r.role)}`}
                    >
                      {roles[r.role] ?? r.role}
                    </span>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {t(`compensationPlan.rhythm.${r.rhythm}`)}
                    {/* Qo'lda tanlangan istisnoni avtomatikdan ajratamiz:
                        kassir «nega bu kunlik odam oylik ro'yxatda?» deb
                        so'rasa, javob shu yerda turadi. */}
                    {r.rhythmAuto ? (
                      <span className="block text-[11px] opacity-70">
                        {t('payday.rhythmAuto')}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatMoney(r.balance)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" onClick={() => setPayRow(r)}>
                      {t('payday.pay')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {payRow ? (
        <RecordEmployeePaymentDialog
          open={!!payRow}
          onOpenChange={(v) => {
            if (!v) setPayRow(null);
          }}
          workerId={payRow.workerId}
          workerName={payRow.workerName}
          balance={Number(payRow.balance)}
          reimbursable={Number(payRow.reimbursable)}
        />
      ) : null}
    </div>
  );
}
