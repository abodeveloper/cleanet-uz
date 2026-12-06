import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, CheckCheck, Info, Smartphone, UserCheck, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { KabinetLinkRow } from '@/components/notifications/KabinetLinkRow';
import { SmsBalanceActions } from '@/components/notifications/SmsBalanceActions';
import { HintTooltip } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { PromoSmsOverview } from '@/modules/promo-sms';
import { promoSmsLeft } from './promo-sms-money';

const H = 'smsCampaigns.hub';

/**
 * Sahifa tepasidagi holat — HAR DOIM, birinchi jo'natmagacha ham (2026-12-06,
 * egasi: «bu yerda balans qanday — bilmaydi»). Rejected (2026-11-30): bo'sh
 * sahifada «0 · 0 so'm · 0» — shuning uchun «Shu oy» faqat jo'natma bo'lganda.
 *
 * Qoidalar (egasi 2026-12-06: birinchi variant «tartibsiz» edi): kartalar teng
 * kenglikda, qiymat hammasida bir o'lchamda, izoh BITTA qator, amal — o'ng
 * yuqoridagi bir xil kichik tugma (sahifadagi yagona yashil tugma — «Yangi
 * jo'natma»). Rang faqat ma'noli: balans rozilarga yetmasa — qizil, aks holda
 * kulrang. Tekin SMS va zaxira izohi — yorliq yonidagi (i) da.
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
  // Zaxira bo'lsa qator aksiyaga QOLADIGAN pulni yozadi: «80 000 so'm» va
  // «≈ 147 ta SMS» yonma-yon bo'linmasdi va rahbar «xato» deb o'yladi
  // (owner 2026-12-06). Zaxira summasi va bitta SMS narxi — (i) da.
  const keep = o.serviceKeep ?? 0;
  const forPromo = o.spendable ?? o.balance;
  const balanceInfo = [
    t(`${H}.status.freeNote`),
    keep > 0 ? t(`${H}.status.keep`, { keep: formatMoney(keep) }) : null,
    keep > 0 && o.partCost ? t(`${H}.status.perPart`, { price: formatMoney(o.partCost) }) + '.' : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <>
      {/* Balans — bitta qator (owner 2026-12-06, «SMS» bo'limi): to'liq hisob,
          sovg'a, tekin SMS va tarix «SMS → Hisob» da. «≈ N ta» — jo'natish
          formasi bilan bir xil (`promoSmsLeft`, zaxira ayirilgan). */}
      <Card className="py-0">
        <CardContent className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4 sm:px-5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground/70">
            <Wallet className="size-[18px]" aria-hidden />
          </span>
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {t('smsCampaigns.metrics.balance')}
            <HintTooltip label={balanceInfo}>
              <button type="button" className="text-muted-foreground/70 hover:text-foreground" aria-label={balanceInfo}>
                <Info className="size-3.5" />
              </button>
            </HintTooltip>
          </span>
          <span className="text-lg font-bold tabular-nums">{formatMoney(o.balance)}</span>
          <span className="min-w-0 flex-1 text-sm text-muted-foreground">
            {keep > 0 ? (
              <span className={cn(short && 'font-medium text-destructive')}>
                {t(`${H}.status.forPromo`, { sum: formatMoney(forPromo), count: formatNumber(left) })}
              </span>
            ) : (
              <>
                <span className={cn(short && 'font-medium text-destructive')}>
                  {t('smsCampaigns.metrics.balanceSms', { count: formatNumber(left) })}
                </span>
                {o.partCost ? ` · ${t(`${H}.status.perPart`, { price: formatMoney(o.partCost) })}` : null}
              </>
            )}
            {' · '}
            <Link to="/sms" className="underline underline-offset-2 hover:text-foreground">
              {t('smsBalance.historyLink')}
            </Link>
          </span>
          <SmsBalanceActions />
        </CardContent>
      </Card>
      <div className={cn('grid gap-3', month ? 'sm:grid-cols-2' : 'sm:grid-cols-1')}>
        <StatusTile
          icon={UserCheck}
          label={t('smsCampaigns.metrics.consented')}
          value={formatNumber(o.consented)}
          hint={o.consentedBySource ? <ConsentSources by={o.consentedBySource} /> : null}
          action={
            <Button variant="outline" size="sm" onClick={() => setGrow(true)}>
              {t(`${H}.status.grow`)}
            </Button>
          }
        />
        {month ? (
          <StatusTile
            icon={CheckCheck}
            label={t('smsCampaigns.metrics.month')}
            value={formatNumber(month.delivered)}
            hint={
              month.held > 0
                ? t(`${H}.status.spentHeld`, { sum: formatMoney(month.spent), held: formatMoney(month.held) })
                : t(`${H}.status.spent`, { sum: formatMoney(month.spent) })
            }
          />
        ) : null}
      </div>
      <ConsentGrowSheet open={grow} onOpenChange={setGrow} o={o} />
    </>
  );
}

/**
 * Rozilik manbalari — belgi, nom va son (owner 2026-12-06: «Botda 0 ·
 * Kabinetda 3 · Xodim orqali 0» bir qator matn «chiroyli emas»). Belgilar
 * «Ko'paytirish» oynasidagi bilan bir xil.
 */
function ConsentSources({ by }: { by: { bot: number; kabinet: number; staff: number } }) {
  const { t } = useTranslation();
  const items: { key: keyof typeof by; icon: LucideIcon }[] = [
    { key: 'bot', icon: Bot },
    { key: 'kabinet', icon: Smartphone },
    { key: 'staff', icon: UserRound },
  ];
  return (
    <span className="mt-0.5 flex flex-wrap gap-1.5">
      {items.map(({ key, icon: Icon }) => (
        <span key={key} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          <Icon className="size-3.5" aria-hidden />
          {t(`smsCampaigns.metrics.source.${key}`)}
          <span className="font-semibold tabular-nums text-foreground">{formatNumber(by[key])}</span>
        </span>
      ))}
    </span>
  );
}

function StatusTile({
  icon: Icon,
  label,
  info,
  value,
  hint,
  action,
}: {
  icon: LucideIcon;
  label: string;
  info?: string;
  value: string;
  hint: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <Card className="py-0">
      <CardContent className="flex h-full flex-col gap-1 p-4 sm:p-5">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-foreground/70">
              <Icon className="size-4" aria-hidden />
            </span>
            {label}
            {info ? (
              <HintTooltip label={info}>
                <button type="button" className="text-muted-foreground/70 hover:text-foreground" aria-label={info}>
                  <Info className="size-3.5" />
                </button>
              </HintTooltip>
            ) : null}
          </span>
          {action}
        </div>
        <p className="text-2xl font-bold tracking-tight tabular-nums">{value}</p>
        {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
      </CardContent>
    </Card>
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
