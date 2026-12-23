import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Smartphone, UserCheck, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { KabinetLinkRow } from '@/components/notifications/KabinetLinkRow';
import { SmsBalanceActions } from '@/components/notifications/SmsBalanceActions';
import { HintedLabel } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { PromoSmsOverview } from '@/modules/promo-sms';
import { promoSmsLeft } from './promo-sms-money';

const H = 'smsCampaigns.hub';
const B = 'smsCampaigns.board';

/**
 * Sahifa tepasidagi holat — HAR DOIM, birinchi jo'natmagacha ham (2026-12-06,
 * egasi: «bu yerda balans qanday — bilmaydi»). «Shu oy» faqat jo'natma bo'lganda.
 *
 * Bitta karta, uch ustun (rahbar tanlagan variant, 2026-12-23): har birida nomi,
 * bitta katta raqam va bitta izoh. Ilgari balans alohida yotiq qator, qolgani
 * ikki karta edi — ro'yxat telefonda uch ekran pastda boshlanardi. Balans SMS
 * SONIDA — bu sahifadagi savol «nechtaga yetadi»; jami summa, zaxira va tekin
 * SMS izohi (?) da, to'liq hisob — «SMS → Hisob».
 */
export function PromoSmsStatusStrip({
  o,
  month,
}: {
  o: PromoSmsOverview;
  month: { delivered: number; spent: number; held: number } | null;
}) {
  const { t } = useTranslation();
  const [grow, setGrow] = useState(false);
  const left = promoSmsLeft(o);
  const short = left < o.consented;
  const keep = o.serviceKeep ?? 0;
  const by = o.consentedBySource;
  const balanceInfo = [
    t(`${B}.balanceTotal`, { sum: formatMoney(o.balance) }),
    keep > 0 ? t(`${H}.status.keep`, { keep: formatMoney(keep) }) : null,
    t(`${H}.status.freeNote`),
  ]
    .filter(Boolean)
    .join(' ');
  const forPromo = { sum: formatMoney(o.spendable ?? o.balance), price: formatMoney(o.partCost ?? 0) };
  return (
    <>
      <Card className="@container overflow-hidden py-0">
        <div
          className={cn(
            'divide-y divide-border/60 @4xl:grid @4xl:divide-x @4xl:divide-y-0',
            month ? '@4xl:grid-cols-3' : '@4xl:grid-cols-2',
          )}
        >
          <Fact
            icon={UserCheck}
            label={t(`${B}.consented`)}
            value={t(`${B}.consentedValue`, { count: formatNumber(o.consented) })}
            hint={
              by
                ? t(`${B}.sources`, {
                    kabinet: formatNumber(by.kabinet),
                    bot: formatNumber(by.bot),
                    staff: formatNumber(by.staff),
                  })
                : null
            }
            action={
              <Button variant="outline" size="sm" onClick={() => setGrow(true)}>
                {t(`${H}.status.grow`)}
              </Button>
            }
          />
          <Fact
            icon={Wallet}
            label={<HintedLabel label={t(`${B}.balance`)} hint={balanceInfo} />}
            value={t(`${B}.balanceValue`, { count: formatNumber(left) })}
            danger={short}
            hint={
              <>
                {short ? <span className="block text-destructive">{t(`${B}.balanceShort`)}</span> : null}
                {o.partCost ? t(`${B}.balanceHint`, forPromo) : null}
              </>
            }
            action={<SmsBalanceActions />}
          />
          {month ? (
            <Fact
              icon={Send}
              label={t('smsCampaigns.metrics.month')}
              value={t(`${B}.monthValue`, { count: formatNumber(month.delivered) })}
              hint={
                month.held > 0
                  ? t(`${B}.spentPending`, { sum: formatMoney(month.spent + month.held), held: formatMoney(month.held) })
                  : t(`${B}.spent`, { sum: formatMoney(month.spent) })
              }
            />
          ) : null}
        </div>
      </Card>
      <ConsentGrowSheet open={grow} onOpenChange={setGrow} o={o} />
    </>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
  hint,
  action,
  danger,
}: {
  icon: LucideIcon;
  label: ReactNode;
  value: string;
  hint: ReactNode;
  action?: ReactNode;
  danger?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 p-5 sm:px-6">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0">{label}</span>
        </span>
        {action}
      </div>
      <p className={cn('text-2xl font-bold tracking-tight tabular-nums', danger && 'text-destructive')}>{value}</p>
      {hint ? <p className="text-sm leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * «Ko'paytirish» — rozilik qayerdan keladi va har manbada nechta. Kabinet
 * havolasi va QR shu yerda (yana «SMS → Avtomatik xabarlar» da).
 */
export function ConsentGrowSheet({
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
  const rows: { key: 'kabinet' | 'bot' | 'staff'; icon: LucideIcon; extra?: ReactNode }[] = [
    { key: 'kabinet', icon: Smartphone, extra: <KabinetLinkRow size="sm" /> },
    { key: 'bot', icon: Bot },
    { key: 'staff', icon: UserRound },
  ];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-card p-0 text-foreground sm:max-w-md">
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
