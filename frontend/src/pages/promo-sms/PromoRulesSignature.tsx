import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  ExternalLink,
  FileSignature,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatDateValue } from '@/lib/format-date';
import { useCompanyBranding } from '@/modules/companies/hooks/useCompanyBranding';
import { useAcceptPromoRules, usePromoSmsTemplates, type PromoSmsOverview } from '@/modules/promo-sms';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';

const S = 'smsCampaigns.legal.sign';
const LAW_URL = 'https://lex.uz/docs/6052633';
const PROMISES = ['consent', 'truth', 'responsibility'] as const;

/**
 * Qoidalarni qabul qilish — hujjat imzosi (rahbar A variantni tanladi,
 * 2026-12-24): chapda korxona nimaga rozi bo'ladi, o'ngda kim, qachon va bitta
 * tugma; keyin imzo shu joyda qoladi. Ilgari katakcha va xira tugma edi: kim
 * nimaga imzo qo'yishi va tugma nega bosilmasligi ko'rinmasdi. Rejected: bitta
 * yopishqoq qator (majburiyat ko'rinmaydi) va har qismni «Tushundim» deb
 * belgilash (to'rt marta bosish).
 */
export function PromoRulesSignature({ o }: { o: PromoSmsOverview }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const locale = useLocaleStore((s) => s.locale);
  const user = useAuthStore((s) => s.user);
  const company = useCompanyBranding().data?.name;
  const accept = useAcceptPromoRules();
  const templates = usePromoSmsTemplates();
  const signed = !!o.rulesAccepted;
  // Imzo — korxona majburiyati, faqat rahbar (`acceptRules` serverda ham).
  const owner = user?.role === 'company_admin';

  const who: { icon: LucideIcon; label: string; value: string }[] = [];
  if (company) who.push({ icon: Building2, label: t(`${S}.company`), value: company });
  const signer = signed ? o.rulesAcceptedByName : owner ? user?.fullName : null;
  if (signer) who.push({ icon: UserRound, label: t(`${S}.owner`), value: signer });
  // Imzo sanasi aniq yoziladi — «Bugun 12:40» ertaga yolg'on bo'lib qolardi.
  const date = signed
    ? o.rulesAcceptedAt && formatDateValue(o.rulesAcceptedAt, locale, { withTime: true, absolute: true })
    : owner && formatDateAbsolute(new Date());
  if (date) who.push({ icon: CalendarDays, label: t(`${S}.date`), value: date });

  const hasReady = templates.data?.some((x) => x.moderation === 'approved' && !x.stale);

  return (
    <Card className="@container gap-0 overflow-hidden py-0">
      <div className="@3xl:grid @3xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-4 p-5 sm:p-6">
          <div>
            <h3 className="text-lg font-semibold tracking-tight">{t(signed ? 'smsCampaigns.legal.acceptedTitle' : `${S}.title`)}</h3>
            {/* «Rozilik berasiz» — imzolaydigan rahbarga; menejerga o'ngda kim qabul qilishi aytiladi. */}
            {signed || owner ? (
              <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{t(signed ? `${S}.doneHint` : `${S}.hint`)}</p>
            ) : null}
          </div>
          <ul className="space-y-2.5">
            {PROMISES.map((key) => (
              <li key={key} className="flex items-start gap-2.5 text-[15px] leading-snug">
                <span className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <Check className="size-3.5" aria-hidden />
                </span>
                {t(`${S}.promise.${key}`)}
              </li>
            ))}
          </ul>
          <p className="text-sm leading-snug text-muted-foreground">
            {t('smsCampaigns.legal.disclaimer')}{' '}
            <a
              href={LAW_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {t('smsCampaigns.legal.lawLink')}
              {'\u00a0'}
              <ExternalLink className="inline size-3.5 align-[-2px]" aria-hidden />
            </a>
          </p>
        </div>

        <div className="flex flex-col gap-4 border-t bg-muted/30 p-5 sm:p-6 @3xl:border-l @3xl:border-t-0">
          <dl className="space-y-3">
            {who.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start gap-3 text-sm leading-snug">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 break-words font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-auto border-t border-dashed border-border pt-4">
            {signed ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-3 font-semibold">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <BadgeCheck className="size-6" aria-hidden />
                  </span>
                  {t(`${S}.signed`)}
                </span>
                <Button asChild variant="outline">
                  {/* Tasdiqlangan matn bor — darhol jo'natma, yo'q — avval matn yoziladi. */}
                  <Link to={hasReady ? '/promo-sms/new' : '/promo-sms?tab=texts'}>
                    {t(hasReady ? `${S}.nextSend` : `${S}.nextText`)}
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </Button>
              </div>
            ) : owner ? (
              <Button size="lg" className="w-full" disabled={accept.isPending} onClick={() => accept.mutate(undefined)}>
                <FileSignature className="size-4" aria-hidden />
                {t(`${S}.button`)}
              </Button>
            ) : (
              <p className="text-sm leading-snug text-muted-foreground">{t('smsCampaigns.legal.ownerSigns')}</p>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
