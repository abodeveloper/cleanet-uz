import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Plus, Send, Smartphone, UserCheck, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { KabinetLinkRow } from '@/components/notifications/KabinetLinkRow';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { MetricCard } from '@/pages/dashboard/_components';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import type { PromoSmsOverview } from '@/modules/promo-sms';
import { PROMO_TOPUP_URL, promoSmsLeft } from './promo-sms-money';

const H = 'smsCampaigns.hub';

/**
 * Sahifa tepasidagi holat — HAR DOIM, birinchi jo'natmagacha ham (2026-12-06,
 * egasi: «bu yerda balans qanday — bilmaydi»). Balans aksiya SMS'i hisobida,
 * shu sahifaning o'zida to'ldirish. Rejected (2026-11-30): bo'sh sahifada
 * «0 · 0 so'm · 0» — shuning uchun «Shu oy» faqat jo'natma bo'lganda.
 */
export function PromoSmsStatusStrip({
  o,
  month,
}: {
  o: PromoSmsOverview;
  month: { delivered: number; spent: number } | null;
}) {
  const { t } = useTranslation();
  const [grow, setGrow] = useState(false);
  return (
    <>
      <div className={month ? 'grid gap-3 lg:grid-cols-[1.4fr_1fr_1fr]' : 'grid gap-3 sm:grid-cols-[1.4fr_1fr]'}>
        <MetricCard
          label={t('smsCampaigns.metrics.balance')}
          value={formatMoney(o.balance)}
          icon={Wallet}
          sub={
            <span className="block space-y-1.5">
              <span className="block text-sm font-semibold text-primary">
                {t('smsCampaigns.metrics.balanceSms', { count: formatNumber(promoSmsLeft(o)) })}
              </span>
              <span className="block leading-relaxed text-muted-foreground">
                {o.partCost ? `${t(`${H}.status.perPart`, { price: formatMoney(o.partCost) })} ` : null}
                {t(`${H}.status.freeNote`)}
                {o.serviceKeep ? ` ${t(`${H}.status.keep`, { keep: formatMoney(o.serviceKeep) })}` : null}
              </span>
              <Button size="sm" asChild>
                <Link to={PROMO_TOPUP_URL}>
                  <Plus className="size-4" />
                  {t(`${H}.status.topup`)}
                </Link>
              </Button>
            </span>
          }
        />
        <MetricCard
          label={t('smsCampaigns.metrics.consented')}
          value={formatNumber(o.consented)}
          icon={UserCheck}
          sub={
            <span className="block space-y-1.5">
              {o.consentedBySource ? (
                <span className="block text-muted-foreground">
                  {t('smsCampaigns.metrics.bySource', o.consentedBySource)}
                </span>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => setGrow(true)}>
                {t(`${H}.status.grow`)}
              </Button>
            </span>
          }
        />
        {month ? (
          <MetricCard
            label={t('smsCampaigns.metrics.month')}
            value={formatNumber(month.delivered)}
            icon={Send}
            sub={t(`${H}.status.spent`, { sum: formatMoney(month.spent) })}
          />
        ) : null}
      </div>
      <ConsentGrowSheet open={grow} onOpenChange={setGrow} o={o} />
    </>
  );
}

/**
 * «Ko'paytirish» — rozilik qayerdan keladi va har manbada nechta. Kabinet
 * havolasi va QR shu yerda (avval faqat «Sozlamalar → Mijozlarga xabarlar» da).
 */
function ConsentGrowSheet({
  open,
  onOpenChange,
  o,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  o: PromoSmsOverview;
}) {
  const { t } = useTranslation();
  const src = o.consentedBySource;
  const rows: { key: 'kabinet' | 'bot' | 'staff'; icon: LucideIcon; extra?: React.ReactNode }[] = [
    { key: 'kabinet', icon: Smartphone, extra: <KabinetLinkRow size="sm" /> },
    { key: 'bot', icon: Bot },
    { key: 'staff', icon: UserRound },
  ];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-md">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle>{t(`${H}.grow.title`)}</SheetTitle>
          <SheetDescription>{t(`${H}.grow.intro`)}</SheetDescription>
        </SheetHeader>
        <ul className="divide-y divide-border/70 px-5">
          {rows.map(({ key, icon: Icon, extra }) => (
            <li key={key} className="flex gap-3 py-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="flex items-baseline justify-between gap-3 font-medium">
                  {t(`${H}.grow.${key}`)}
                  {src ? <span className="text-lg font-bold tabular-nums">{formatNumber(src[key])}</span> : null}
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground">{t(`${H}.grow.${key}Hint`)}</p>
                {extra ? <div className="pt-2">{extra}</div> : null}
              </div>
            </li>
          ))}
        </ul>
        <div className="border-t px-5 py-4">
          <Button variant="outline" asChild>
            <Link to="/customers?promoSms=yes">{t(`${H}.grow.all`)} →</Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
