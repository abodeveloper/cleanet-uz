import { useState } from 'react';
import {
  Ban,
  BadgeCheck,
  Check,
  Clock,
  ExternalLink,
  Gavel,
  Gift,
  Languages,
  Repeat,
  ScrollText,
  ShieldCheck,
  UserCheck,
  UserX,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { InfoCallout } from '@/components/common/InfoCallout';
import { useFormatDate, useTranslation } from '@/i18n';
import { useAcceptPromoRules, usePromoSmsOverview } from '@/modules/promo-sms';

/**
 * Qoidalar — mazmun va manba bir joyda (to'rt tilda `smsCampaigns.legal.*`).
 * Matn mazmunan o'zgarsa backend `PROMO_SMS_RULES_VERSION` ham yangilanadi —
 * rahbar qayta qabul qiladi.
 *
 * Uch guruh (kimga/qachon, matn, tekshiruv): 11 ta bir xil karta tekis
 * to'rda o'qilmasdi — rahbar qaysi biri yuborishga, qaysi biri matnga
 * tegishli ekanini ko'rmasdi (2026-12-01).
 */
const GROUPS: { title: string; rules: { key: string; icon: LucideIcon }[] }[] = [
  {
    title: 'groupAudience',
    rules: [
      { key: 'consent', icon: UserCheck },
      { key: 'time', icon: Clock },
      { key: 'limit', icon: Repeat },
      { key: 'optout', icon: UserX },
    ],
  },
  {
    title: 'groupContent',
    rules: [
      { key: 'truth', icon: BadgeCheck },
      { key: 'currency', icon: Wallet },
      { key: 'language', icon: Languages },
      { key: 'prize', icon: Gift },
      { key: 'forbidden', icon: Ban },
    ],
  },
  {
    title: 'groupProcess',
    rules: [
      { key: 'moderation', icon: ShieldCheck },
      { key: 'responsibility', icon: Gavel },
    ],
  },
];

/** Butun ro'yxat bo'yicha tartib raqami (guruhlar ichida uzilmaydi). */
const RULE_NO = new Map(GROUPS.flatMap((g) => g.rules).map((r, i) => [r.key, i + 1]));

const LAW_URL = 'https://lex.uz/docs/6052633';

/**
 * «Qoidalar» tabi: reklama SMS'i bo'yicha qonun va Eskiz talablari — korxona
 * (reklama beruvchi) tilida, har bandda manba. Birinchi jo'natmadan oldin
 * rahbar bir marta qabul qiladi (kim/qachon saqlanadi). Rejected (2026-11-30):
 * qoidalarni turli izohlarga sochib qo'yish — korxona bir joyda ko'rmasdi.
 */
export function PromoSmsRulesTab() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const overview = usePromoSmsOverview();
  const accept = useAcceptPromoRules();
  const [read, setRead] = useState(false);
  const o = overview.data;
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight">{t('smsCampaigns.legal.title')}</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{t('smsCampaigns.legal.intro')}</p>
      </div>

      {o && !o.rulesAccepted && (
        <InfoCallout tone="warning">{t('smsCampaigns.legal.notAccepted')}</InfoCallout>
      )}

      {GROUPS.map((group) => (
        <section key={group.title} className="space-y-3">
          <div className="flex items-center gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t(`smsCampaigns.legal.${group.title}`)}
            </h3>
            <div className="h-px flex-1 bg-border" />
          </div>
          <Card className="overflow-hidden py-0">
            <ul className="divide-y divide-border/70">
              {group.rules.map(({ key, icon: Icon }) => (
                <li key={key} className="flex gap-4 px-5 py-4 lg:items-start">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
                    <Icon className="size-[18px]" />
                  </span>
                  <div className="grid min-w-0 flex-1 gap-1 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-x-8">
                    <h4 className="flex items-baseline gap-2 text-[15px] font-semibold leading-snug">
                      <span className="text-xs font-medium tabular-nums text-muted-foreground">
                        {String(RULE_NO.get(key)).padStart(2, '0')}
                      </span>
                      {t(`smsCampaigns.legal.${key}.title`)}
                    </h4>
                    <p
                      className="order-last flex items-start gap-1.5 pt-1 text-xs text-muted-foreground lg:order-none lg:row-span-2"
                      title={t('smsCampaigns.legal.sourceLabel')}
                    >
                      <ScrollText className="mt-px size-3.5 shrink-0" />
                      <span>{t(`smsCampaigns.legal.${key}.source`)}</span>
                    </p>
                    <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground lg:row-start-2">
                      {t(`smsCampaigns.legal.${key}.text`)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}

      <Card className={o?.rulesAccepted ? 'border-primary/30 bg-primary/5' : undefined}>
        <CardContent className="space-y-4 p-5">
          {o?.rulesAccepted ? (
            <p className="flex items-center gap-3 text-sm font-medium">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="size-[18px]" />
              </span>
              {t('smsCampaigns.legal.acceptedLine', {
                name: o.rulesAcceptedByName ?? '—',
                when: o.rulesAcceptedAt ? formatDateTime(o.rulesAcceptedAt) : '',
              })}
            </p>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex max-w-2xl cursor-pointer items-start gap-3 text-sm leading-relaxed">
                <Checkbox checked={read} onCheckedChange={(v) => setRead(v === true)} className="mt-0.5" />
                <span>{t('smsCampaigns.legal.acceptCheckbox')}</span>
              </label>
              <Button
                className="shrink-0"
                disabled={!read || accept.isPending}
                onClick={() => accept.mutate(undefined)}
              >
                {t('smsCampaigns.legal.acceptButton')}
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {t('smsCampaigns.legal.disclaimer')}{' '}
            <a
              href={LAW_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              {t('smsCampaigns.legal.lawLink')}
              <ExternalLink className="size-3" />
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
