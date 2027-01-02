import { lowerFirst } from '@/modules/text/join-text';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { SceneIllustration } from '@/components/illustrations';
import { LeftOnLine } from '@/components/users/LeftOnLine';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  HandCoins,
  Wallet,
  CalendarClock,
} from 'lucide-react';
import { MetricCard } from '@/pages/dashboard/_components';
import { LoadingState, PageHeader, UserAvatar } from '@/components/common';
import { PayReceiptChip } from '@/components/payroll/PayReceiptChip';
import { PayReceiptDisputes } from '@/components/payroll/PayReceiptDisputes';
import { SelfPayoutRequests } from '@/components/payroll/SelfPayoutRequests';
import { RecordEmployeePaymentDialog } from '@/components/finance/RecordEmployeePaymentDialog';
import { Button } from '@/components/ui/button';
import {
  formatDayKeyRange,
  paydayReasons,
  paydayToday,
  usePayday,
  useSelfPayouts,
  type PaydayPaidRow,
  type PaydayReason,
  type PaydayResult,
  type PaydayRow,
} from '@/modules/payroll';
import { todayIso } from '@/modules/payroll/open-period';
import { cn, formatMoney } from '@/lib/utils';
import { dictFor, useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

/**
 * «Maosh berish» — kassirning kunlik ish joyi.
 *
 * Sahifa HECH NARSA hisoblamaydi: qoldiq jonli, ro'yxatni pulning to'lov
 * jadvali tuzadi (`payoutComponents`). Kassirning yagona amali — «Pul
 * berish».
 *
 * Dizayn qoidasi — SOKIN va ANIQ. Birinchi versiyada katta raqamlar,
 * «Oylik · 31 avgustgacha» chiplari va «Hisobda yana …» qatorlari bor
 * edi; foydalanuvchi «bugun oylik beryapmizmi yoki ish haqimi — chalkashib
 * ketdim» deb ko'rsatgan. Shuning uchun:
 * - tepada IKKI savolga alohida javob: ish haqi kunimi, oylik kunimi
 *   (`paydayToday`);
 * - har qatorda sabab ODDIY gap bilan — «19–25 sentabr ish haqi»,
 *   «Avgust oyligi» (`paydayReasons`), davrning boshi ham, oxiri ham;
 * - bugungi summadan tashqari qoldiq («Hisobda yana») ko'rsatilmaydi —
 *   bugungi ish qachon berilishini tepadagi javob aytadi.
 */
export function PaydayPage() {
  const { t } = useTranslation();
  const { data, isLoading } = usePayday();
  const [payRow, setPayRow] = useState<PaydayRow | null>(null);

  // So'rovi turgan kassirga ro'yxatdan ikkinchi marta pul berilmasin.
  const waiting = new Set(
    (useSelfPayouts().data ?? []).filter((r) => r.kind === 'payment').map((r) => r.workerId),
  );

  const rows = data?.rows ?? [];
  const overdueRows = rows.filter((r) => r.overdue);
  const dueRows = rows.filter((r) => !r.overdue);
  const paid = data?.paidToday ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('payday.title')}
        description={t('payday.subtitle')}
        icon={CalendarClock}
        help={(compact) => <StaffGuideButton now={{ cashier: 'pay', owner: 'pay' }} money compact={compact} />}
      />

      <PayReceiptDisputes />
      <SelfPayoutRequests />
      {isLoading || !data ? <LoadingState kind="data" /> : null}
      {data ? <PaydayMetrics data={data} /> : null}
      {data ? <TodayCard data={data} /> : null}

      {isLoading || !data ? null : rows.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          {overdueRows.length > 0 ? (
            <ListCard
              title={t('payday.sections.overdue')}
              hint={t('payday.sections.overdueHint')}
              count={overdueRows.length}
              tone="red"
            >
              {overdueRows.map((r) => (
                <PaydayLine
                  key={r.workerId}
                  row={r}
                  waiting={waiting.has(r.workerId)}
                  onPay={() => setPayRow(r)}
                />
              ))}
            </ListCard>
          ) : null}
          {dueRows.length > 0 ? (
            <ListCard title={t('payday.sections.due')} count={dueRows.length}>
              {dueRows.map((r) => (
                <PaydayLine
                  key={r.workerId}
                  row={r}
                  waiting={waiting.has(r.workerId)}
                  onPay={() => setPayRow(r)}
                />
              ))}
            </ListCard>
          ) : null}
        </>
      )}

      {paid.length > 0 ? (
        <ListCard
          title={t('payday.sections.paid')}
          count={paid.length}
          tone="green"
          total={formatMoney(data?.paidTodayTotal ?? 0)}
        >
          {paid.map((p) => (
            <PaidLine key={p.id} row={p} />
          ))}
        </ListCard>
      ) : null}

      {payRow ? (
        <RecordEmployeePaymentDialog
          open={!!payRow}
          onOpenChange={(v) => {
            if (!v) setPayRow(null);
          }}
          workerId={payRow.workerId}
          workerName={payRow.workerName}
          workerRole={payRow.role}
          balance={Number(payRow.balance)}
          leftOn={payRow.leftOn ?? null}
          reimbursable={Number(payRow.reimbursable)}
          // Ro'yxatdagilar BUGUN to'lanadi — oylikchida bu oylik, avans emas.
          payout={{
            rhythm: payRow.rhythm,
            salaried: payRow.salaried,
            nextDay: todayIso(),
            weekday: data?.schedule.weekday,
            dayOfMonth: data?.schedule.dayOfMonth,
            // Avans chegarasi SERVERDAN (`salaryDue`): okladning hali
            // muddati kelmagan ulushi — undan ortig'i avans bo'lib yoziladi.
            due: payRow.salaried ? (payRow.salaryDue ?? null) : null,
            payable: Number(payRow.payable),
            components: payRow.parts,
          }}
        />
      ) : null}
    </div>
  );
}

/** Sana yilsiz — «19 sentabr». */
function useDay() {
  const { locale } = useTranslation();
  const months = dictFor(locale).date.months;
  return {
    day: (key: string) => formatDayKeyRange(key, key, months),
    range: (from: string, to: string) => formatDayKeyRange(from, to, months),
    month: (ym: string) => months[Number(ym.slice(5, 7)) - 1] ?? ym,
  };
}

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/**
 * Uch raqam — `MetricCard` (loyihaning umumiy kartasi): bugun beriladi,
 * kechikkan va bugun berilgan. Kechikkan/berilgan bo'lmasa ham karta
 * turadi — joy sakramasin, «0 so'm» esa javobning o'zi.
 */
function PaydayMetrics({ data }: { data: PaydayResult }) {
  const { t } = useTranslation();
  const rows = data.rows ?? [];
  const grand = data.grandTotal ?? rows.reduce((s, r) => s + Number(r.payable), 0);
  const paid = data.paidToday ?? [];
  // «so'm» bor qiymatni `MetricCard` MATN deb kichik chizadi — summa
  // raqam uslubida uzatiladi (dashboard kartalari bilan bir xil o'lcham).
  const money = (v: string | number) => (
    <span className="text-lg font-semibold leading-none tracking-tight tabular-nums sm:text-xl">
      {formatMoney(v)}
    </span>
  );
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <MetricCard
        className="col-span-2 lg:col-span-1"
        label={t('payday.metrics.total')}
        value={money(grand)}
        icon={HandCoins}
        tone="teal"
        sub={t('payday.heroWorkers', { count: rows.length })}
      />
      <MetricCard
        label={t('payday.metrics.overdue')}
        value={money(data.overdueTotal ?? 0)}
        icon={AlarmClock}
        tone={(data.overdueCount ?? 0) > 0 ? 'red' : 'default'}
        sub={t('payday.heroWorkers', { count: data.overdueCount ?? 0 })}
      />
      <MetricCard
        label={t('payday.metrics.paid')}
        value={money(data.paidTodayTotal ?? 0)}
        icon={CheckCircle2}
        tone={paid.length > 0 ? 'green' : 'default'}
        sub={t('payday.heroWorkers', {
          count: new Set(paid.map((p) => p.workerId)).size,
        })}
      />
    </div>
  );
}

/**
 * TEPADA — bugun to'lov kunimi va QAYSI kunlar uchun. Jadval hammaga
 * bitta (oklad yo'q), shuning uchun bitta javob: «19–25 sentabr kunlari
 * ishlangani uchun. Bugungi ish 3 oktabr kuni beriladi».
 */
function TodayCard({ data }: { data: PaydayResult }) {
  const { t } = useTranslation();
  const { day, range, month } = useDay();
  const rhythm =
    data.workRhythm === 'on_demand' || data.workRhythm === 'semi_monthly'
      ? 'weekly'
      : data.workRhythm;
  const today = paydayToday(data.date, rhythm, data.schedule);
  const work =
    today.work.kind === 'daily'
      ? { on: true, detail: t('payday.today.workDaily') }
      : today.work.kind === 'today'
        ? {
            on: true,
            detail: [
              t(today.work.monthly ? 'payday.today.workForMonth' : 'payday.today.workFor', {
                range: today.work.monthly
                  ? month(today.work.to.slice(0, 7))
                  : range(today.work.from, today.work.to),
              }),
              today.work.next
                ? t('payday.today.workTodayLater', { date: day(today.work.next) })
                : null,
            ]
              .filter(Boolean)
              .join(' '),
          }
        : {
            on: false,
            detail: today.work.next
              ? t('payday.today.next', { date: day(today.work.next) })
              : '',
          };
  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-(--shadow-card)">
      <TodayCell
        icon={Briefcase}
        label={t('payday.today.work')}
        on={work.on}
        detail={work.detail}
      />
    </div>
  );
}

function TodayCell({
  icon: Icon,
  label,
  on,
  detail,
}: {
  icon: typeof Wallet;
  label: string;
  on: boolean;
  detail: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex gap-3 px-4 py-3.5">
      <span
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
          on ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className="font-semibold">{label}</span>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
              on ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
            )}
          >
            <span
              className={cn('size-1.5 rounded-full', on ? 'bg-primary' : 'bg-muted-foreground/60')}
            />
            {on ? t('payday.today.on') : t('payday.today.off')}
          </span>
        </p>
        {detail ? (
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</p>
        ) : null}
      </div>
    </div>
  );
}

function ListCard({
  title,
  hint,
  count,
  tone,
  total,
  children,
}: {
  title: string;
  hint?: string;
  count: number;
  tone?: 'red' | 'green';
  total?: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-(--shadow-card)">
      <header className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
        {tone ? (
          <span
            className={cn('size-2 rounded-full', tone === 'red' ? 'bg-red-500' : 'bg-emerald-500')}
          />
        ) : null}
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
        {hint ? (
          <span className="hidden text-xs text-muted-foreground sm:inline">{hint}</span>
        ) : null}
        {total ? (
          <span className="ml-auto text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {total}
          </span>
        ) : null}
      </header>
      <div className="divide-y divide-border/60">{children}</div>
    </section>
  );
}

/** Sabab matni — «19–25 sentabr ish haqi · 3 hafta», «Avgust oyligi». */
function useReasonText() {
  const { t } = useTranslation();
  const { day, range, month } = useDay();
  return (r: PaydayReason): string => {
    if (r.type === 'daily') return t('payday.reason.daily');
    if (r.type === 'month') {
      const m =
        r.fromMonth === r.toMonth
          ? month(r.toMonth)
          : `${month(r.fromMonth)}–${month(r.toMonth)}`;
      return capitalize(
        t(`payday.reason.${r.what === 'work' ? 'workMonth' : r.what}`, { month: m }),
      );
    }
    const base = r.from
      ? t(`payday.reason.${r.what}Range`, { range: range(r.from, r.to) })
      : t(`payday.reason.${r.what}Until`, { date: day(r.to) });
    return capitalize(
      r.weeks > 1 ? `${base}, ${t('payday.reason.weeks', { count: r.weeks })}` : base,
    );
  };
}

function PaydayLine({
  row: r,
  waiting,
  onPay,
}: {
  row: PaydayRow;
  waiting: boolean;
  onPay: () => void;
}) {
  const { t } = useTranslation();
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { positions: roles } = useLabels();
  const { formatDateAbsolute } = useFormatDate();
  const { day } = useDay();
  const reasonText = useReasonText();
  const reasons = paydayReasons(r.parts);

  return (
    <div className="flex flex-col gap-2 px-4 py-3 sm:grid sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8.5rem_auto] sm:items-center sm:gap-4">
      <Person name={r.workerName} avatarUrl={r.avatarUrl} role={roles[r.role] ?? r.role} id={r.workerId}>
        {r.leftOn ? <LeftOnLine date={formatDateAbsolute(r.leftOn)} /> : null}
      </Person>

      {/* NIMA UCHUN + oxirgi to'lov. */}
      <div className="min-w-0 pl-11 sm:pl-0">
        <p className="text-sm">
          {reasons.map((x, i) => (
            <span key={i}>
              {i > 0 ? <span className="text-muted-foreground"> + </span> : null}
              <span className={cn(x.overdue && 'text-red-600 dark:text-red-400')}>
                {reasonText(x)}
              </span>
            </span>
          ))}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {r.lastPayment
            ? t('payday.lastPaymentShort', {
                date: day(r.lastPayment.day),
                amount: formatMoney(r.lastPayment.amount),
              })
            : t('payday.neverPaid')}
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 pl-11 sm:contents">
        <p className="text-base font-semibold tabular-nums sm:text-right">
          {formatMoney(r.payable)}
        </p>
        {waiting ? (
          <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
            {t('selfPayout.waiting')}
          </span>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={onPay}
            className="gap-1.5 rounded-lg border-primary/40 text-primary hover:bg-primary hover:text-primary-foreground"
          >
            <HandCoins className="size-3.5" />
            {t('payday.pay')}
          </Button>
        )}
      </div>
    </div>
  );
}

function PaidLine({ row: p }: { row: PaydayPaidRow }) {
  const { t } = useTranslation();
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { positions: roles } = useLabels();
  const { formatDateTime } = useFormatDate();
  const typeLabel =
    p.type === 'advance'
      ? t('payday.paidType.advance')
      : p.type === 'reimbursement'
        ? t('payday.paidType.reimbursement')
        : null;
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Person name={p.workerName} avatarUrl={p.avatarUrl} role={p.role ? (roles[p.role] ?? p.role) : ''} id={p.workerId} />
      <p className="hidden min-w-0 flex-1 truncate text-xs text-muted-foreground sm:block">
        {[
          formatDateTime(p.paidAt),
          p.recordedByName ? lowerFirst(t('payday.paidBy', { name: p.recordedByName })) : null,
          typeLabel,
        ]
          .filter(Boolean)
          .join(', ')}
      </p>
      <div className="ml-auto flex max-w-[50%] shrink-0 flex-col items-end gap-1">
        <p className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
          {formatMoney(p.amount)}
        </p>
        {p.receipt ? <PayReceiptChip state={p.receipt} /> : null}
      </div>
    </div>
  );
}

function Person({
  name,
  avatarUrl,
  role,
  id,
  children,
}: {
  name: string;
  avatarUrl?: string | null;
  role: string;
  id: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <UserAvatar
        fullName={name}
        avatarUrl={avatarUrl}
        className="size-8 shrink-0"
        fallbackClassName="bg-muted text-xs font-semibold text-muted-foreground"
      />
      <div className="min-w-0">
        <Link to={`/users/${id}?tab=account`} className="block truncate text-sm font-medium hover:underline">
          {name}
        </Link>
        {role ? <p className="truncate text-xs text-muted-foreground">{role}</p> : null}
        {children}
      </div>
    </div>
  );
}

function EmptyState() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 pb-8 pt-4 shadow-[var(--shadow-card)] text-center">
      <SceneIllustration scene="moneyEmpty" className="max-w-[220px]" />
      <p className="text-sm font-semibold">{t('payday.emptyTitle')}</p>
      <p className="max-w-md text-xs leading-relaxed text-muted-foreground">{t('payday.emptyBody')}</p>
      <Button asChild variant="outline" size="sm" className="gap-1.5">
        <Link to="/payroll/accounts">
          {t('payday.openAccounts')}
          <ArrowRight className="size-3.5" />
        </Link>
      </Button>
    </div>
  );
}
