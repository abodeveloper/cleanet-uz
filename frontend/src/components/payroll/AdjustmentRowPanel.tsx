import { Link } from 'react-router-dom';
import {
  CalendarCheck2,
  ClipboardList,
  PackageSearch,
  RotateCcw,
  Scissors,
  UserPen,
  type LucideIcon,
} from 'lucide-react';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { cn, formatMoney } from '@/lib/utils';
import type { AdjustmentRowDetail } from '@/modules/payroll';

/**
 * Hisob tarixidagi mukofot/jarima qatori OCHILGANDA — pul qayerdan
 * kelgani yoki nima uchun ayirilgani.
 *
 * Ilgari tizim jarimasi qatorida faqat izoh turardi va u yonidagi belgini
 * takrorlardi («Qayta yuvish — ish haqi qaytarildi» ikki marta): qaysi
 * gilam, qachon yuvilgan, kim qaytargan, nega va summa qanday chiqqani
 * ko'rinmasdi. Qiymatlar backend `adjustmentDetails` dan (ish yozuvi va
 * buyum), ya'ni YOZILGAN paytdagi haqiqat.
 */
export function AdjustmentRowPanel({
  detail,
  amount,
  links = true,
}: {
  detail: AdjustmentRowDetail;
  amount: number;
  links?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { serviceUnits, roles } = useLabels();
  const unit = (u: string | null) =>
    u ? ((serviceUnits as Record<string, string>)[u] ?? u) : '';
  const rw = detail.rewash;
  const orderLabel = detail.order
    ? [`№ ${detail.order.number}`, detail.item?.code].filter(Boolean).join(' · ')
    : detail.item?.code ?? null;

  const orderValue = orderLabel ? (
    links && detail.order ? (
      <Link
        to={`/orders/${detail.order.id}`}
        className="font-semibold text-primary hover:underline"
      >
        {orderLabel}
      </Link>
    ) : (
      orderLabel
    )
  ) : null;

  // QAYTA YUVISH — buyum, ish, qachon, kim, nega va (ish haqi qaytarilganda)
  // formula.
  if (rw) {
    const measure = rw.measure ?? detail.item?.measure ?? null;
    const unitText = unit(detail.item?.unit ?? null);
    const share = rw.share ?? 1;
    const categories = [rw.category, ...rw.extraCategories].filter(
      (c): c is string => !!c,
    );
    const returnedBy = rw.byClient
      ? t('payroll.statement.rewash.byClient')
      : rw.returnedBy
        ? [
            rw.returnedByRole
              ? ((roles as Record<string, string>)[rw.returnedByRole] ?? '')
              : '',
            rw.returnedBy,
          ]
            .filter(Boolean)
            .join(' ')
        : t('payroll.statement.rewash.byWorkshop');

    return (
      <div className="@container space-y-3">
        <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
          <Fact
            icon={PackageSearch}
            label={t('payroll.statement.rewash.item')}
            value={orderValue ?? '—'}
            sub={detail.item?.service ?? null}
          />
          <Fact
            icon={Scissors}
            label={t('payroll.statement.rewash.work')}
            value={t(`payroll.statement.work.roles.${rw.role}`)}
            sub={
              measure != null
                ? `${formatNumber(measure)} ${unitText}`.trim()
                : null
            }
          />
          <Fact
            icon={CalendarCheck2}
            label={t('payroll.statement.rewash.workedAt')}
            value={rw.workedAt ? formatDateTime(rw.workedAt) : '—'}
            sub={
              rw.kind === 'payback'
                ? t('payroll.statement.rewash.workedAtSub')
                : null
            }
          />
          <Fact
            icon={RotateCcw}
            tone="warning"
            label={t('payroll.statement.rewash.returnedAt')}
            value={rw.returnedAt ? formatDateTime(rw.returnedAt) : '—'}
            sub={returnedBy}
          />
        </div>

        {categories.length || rw.reason ? (
          <div className="rounded-lg bg-background px-3 py-2.5 ring-1 ring-border/60 dark:ring-white/10">
            <p className="text-[11px] font-medium text-muted-foreground">
              {t('payroll.statement.rewash.reason')}
            </p>
            {categories.length ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {categories.map((c) => (
                  <span
                    key={c}
                    className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-500/25 dark:text-amber-200"
                  >
                    {t(`rewashCategories.${c}`)}
                  </span>
                ))}
              </div>
            ) : null}
            {rw.reason ? (
              <p className="mt-1.5 text-sm leading-relaxed">«{rw.reason}»</p>
            ) : null}
          </div>
        ) : null}

        {rw.kind === 'payback' ? (
          <>
            {measure != null && rw.unitRate != null ? (
              <p className="rounded-lg bg-red-500/8 px-3 py-2 text-sm font-medium tabular-nums text-red-800 ring-1 ring-red-500/20 dark:text-red-200">
                {/* Jamoa ishida ulush formulaning ICHIDA: «· ulush 50%» oxirida
                    tursa 20 × 2 200 = 22 000 bo'lib, hisob ko'z bilan mos
                    kelmasdi. */}
                {t(
                  share < 0.999
                    ? 'payroll.statement.rewash.formulaShared'
                    : 'payroll.statement.rewash.formula',
                  {
                    measure: formatNumber(measure),
                    unit: unitText,
                    rate: formatMoney(rw.unitRate),
                    pct: formatNumber(Math.round(share * 1000) / 10),
                    amount: formatMoney(amount),
                  },
                )}
              </p>
            ) : null}
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {t('payroll.statement.rewash.paybackNote')}
            </p>
          </>
        ) : (
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {rw.byClient
              ? t('payroll.statement.rewash.penaltyNoteClient')
              : t('payroll.statement.rewash.penaltyNote')}
          </p>
        )}
      </div>
    );
  }

  // Boshqa yozuvlar — buyurtma/buyum, yo'qotish ishi va kim yozgan.
  return (
    <div className="@container space-y-3">
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
        {orderValue ? (
          <Fact
            icon={PackageSearch}
            label={t('payroll.statement.rewash.item')}
            value={orderValue}
            sub={detail.item?.service ?? null}
          />
        ) : null}
        {detail.recordedBy ? (
          <Fact
            icon={UserPen}
            label={t('payroll.statement.detail.recordedBy')}
            value={detail.recordedBy}
          />
        ) : null}
        {detail.lossCaseId ? (
          <Fact
            icon={ClipboardList}
            label={t('payroll.statement.detail.lossCase')}
            value={
              links ? (
                <Link
                  to={`/losses/${detail.lossCaseId}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {t('payroll.statement.detail.lossCaseOpen')}
                </Link>
              ) : (
                t('payroll.statement.detail.lossCaseOpen')
              )
            }
          />
        ) : null}
      </div>
    </div>
  );
}

/** Panel paydo bo'ladimi — ko'rsatadigan narsasi bormi. */
export function hasAdjustmentPanel(
  detail: AdjustmentRowDetail | null | undefined,
): boolean {
  return !!detail && !!(detail.rewash || detail.order || detail.item || detail.lossCaseId);
}

function Fact({
  icon: Icon,
  label,
  value,
  sub,
  tone = 'default',
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  sub?: string | null;
  tone?: 'default' | 'warning';
}) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-lg px-3 py-2.5 ring-1',
        tone === 'warning'
          ? 'bg-amber-500/8 ring-amber-500/25'
          : 'bg-background ring-border/60 dark:ring-white/10',
      )}
    >
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-1 break-words text-sm font-semibold leading-snug tabular-nums">
        {value}
      </p>
      {sub ? (
        <p className="mt-0.5 break-words text-[11px] leading-snug text-muted-foreground">
          {sub}
        </p>
      ) : null}
    </div>
  );
}
