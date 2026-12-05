import { useState } from 'react';
import {
  Ban,
  BadgeCheck,
  Check,
  ChevronRight,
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
import { PromoSmsLimitsList } from './PromoSmsLimits';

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
        <p className="text-sm leading-relaxed text-muted-foreground">{t('smsCampaigns.legal.intro')}</p>
      </div>

      {o && !o.rulesAccepted && (
        <InfoCallout tone="warning">{t('smsCampaigns.legal.notAccepted')}</InfoCallout>
      )}

      {/* Ikki ustun (2026-12-06, egasi tasdiqlagan maket): chapda tizim O'ZI
          bajaradigan cheklovlar, o'ngda qonun bo'yicha korxona javobgarligi.
          Avval hammasi bitta 11 bandlik ro'yxat edi — «qoidalar sochilib yotibdi». */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start">
        <Card>
          <CardContent className="space-y-1 p-5">
            <h3 className="text-base font-semibold">{t('smsCampaigns.hub.limits.title')}</h3>
            <p className="text-sm text-muted-foreground">{t('smsCampaigns.hub.limits.hint')}</p>
            <PromoSmsLimitsList />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="overflow-hidden py-0">
            <div className="space-y-1 px-5 pb-2 pt-5">
              <h3 className="text-base font-semibold">{t('smsCampaigns.hub.legalTitle')}</h3>
              <p className="text-sm text-muted-foreground">{t('smsCampaigns.hub.legalHint')}</p>
            </div>
            {GROUPS.map((group) => (
              <section key={group.title}>
                <h4 className="bg-muted/40 px-5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {t(`smsCampaigns.legal.${group.title}`)}
                </h4>
                <ul className="divide-y divide-border/70">
                  {group.rules.map(({ key, icon: Icon }) => (
                    <li key={key}>
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 hover:bg-muted/30 [&::-webkit-details-marker]:hidden">
                          <Icon className="size-4 shrink-0 text-primary" aria-hidden />
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {String(RULE_NO.get(key)).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1 text-sm font-medium">
                            {t(`smsCampaigns.legal.${key}.title`)}
                          </span>
                          <ChevronRight
                            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                            aria-hidden
                          />
                        </summary>
                        <div className="space-y-1.5 px-5 pb-4 pl-[3.75rem]">
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            {t(`smsCampaigns.legal.${key}.text`)}
                          </p>
                          <p
                            className="flex items-start gap-1.5 text-xs text-muted-foreground"
                            title={t('smsCampaigns.legal.sourceLabel')}
                          >
                            <ScrollText className="mt-px size-3.5 shrink-0" />
                            <span>{t(`smsCampaigns.legal.${key}.source`)}</span>
                          </p>
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </Card>

          <Card className={o?.rulesAccepted ? 'border-primary/30' : undefined}>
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
                  <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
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
      </div>
    </div>
  );
}
