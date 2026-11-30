import { useState } from 'react';
import {
  Ban,
  BadgeCheck,
  Clock,
  Gavel,
  Gift,
  Languages,
  Repeat,
  ShieldCheck,
  UserCheck,
  UserX,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { useFormatDate, useTranslation } from '@/i18n';
import { useAcceptPromoRules, usePromoSmsOverview } from '@/modules/promo-sms';

/**
 * Qoidalar — mazmun va manba bir joyda (to'rt tilda `smsCampaigns.legal.*`).
 * Matn mazmunan o'zgarsa backend `PROMO_SMS_RULES_VERSION` ham yangilanadi —
 * rahbar qayta qabul qiladi.
 */
const RULES: { key: string; icon: LucideIcon }[] = [
  { key: 'consent', icon: UserCheck },
  { key: 'time', icon: Clock },
  { key: 'limit', icon: Repeat },
  { key: 'optout', icon: UserX },
  { key: 'truth', icon: BadgeCheck },
  { key: 'currency', icon: Wallet },
  { key: 'language', icon: Languages },
  { key: 'prize', icon: Gift },
  { key: 'forbidden', icon: Ban },
  { key: 'moderation', icon: ShieldCheck },
  { key: 'responsibility', icon: Gavel },
];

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
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">{t('smsCampaigns.legal.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('smsCampaigns.legal.intro')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {RULES.map(({ key, icon: Icon }) => (
          <Card key={key}>
            <CardContent className="flex h-full flex-col gap-2 p-4">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
                  <Icon className="size-4" />
                </span>
                <h3 className="text-sm font-semibold">{t(`smsCampaigns.legal.${key}.title`)}</h3>
              </div>
              <p className="flex-1 text-sm text-muted-foreground">{t(`smsCampaigns.legal.${key}.text`)}</p>
              <p className="text-xs text-muted-foreground/80">{t(`smsCampaigns.legal.${key}.source`)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-3 p-4 sm:p-5">
          {o?.rulesAccepted ? (
            <p className="flex items-center gap-2 text-sm">
              <BadgeCheck className="size-4 text-primary" />
              {t('smsCampaigns.legal.acceptedLine', {
                name: o.rulesAcceptedByName ?? '—',
                when: o.rulesAcceptedAt ? formatDateTime(o.rulesAcceptedAt) : '',
              })}
            </p>
          ) : (
            <>
              <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                <Checkbox checked={read} onCheckedChange={(v) => setRead(v === true)} className="mt-0.5" />
                <span>{t('smsCampaigns.legal.acceptCheckbox')}</span>
              </label>
              <Button disabled={!read || accept.isPending} onClick={() => accept.mutate(undefined)}>
                {t('smsCampaigns.legal.acceptButton')}
              </Button>
            </>
          )}
          <p className="text-xs text-muted-foreground">
            {t('smsCampaigns.legal.disclaimer')}{' '}
            <a href={LAW_URL} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
              {t('smsCampaigns.legal.lawLink')}
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
