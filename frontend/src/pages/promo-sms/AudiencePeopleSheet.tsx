import { Link } from 'react-router-dom';
import { ChevronRight, Phone } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { usePromoAudiencePeople, type PromoAudience } from '@/modules/promo-sms';
import { useAudienceLabel } from './promo-sms-parts';

/**
 * «N kishiga boradi» ortidagi odamlar — server `countRecipients` bilan aynan
 * bir shartdan oladi, shuning uchun son va ro'yxat farq qilmaydi. Har qator
 * mijoz kartasiga olib boradi (u yerda rozilikni o'chirish mumkin).
 * Rahbar «shu bir kishi kim?» deb so'radi (2026-12-01).
 */
export function AudiencePeopleSheet({
  audience,
  open,
  onOpenChange,
}: {
  audience: PromoAudience;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const { data, isLoading } = usePromoAudiencePeople(audience, open);
  const people = data?.people ?? [];
  const more = data ? data.total - people.length : 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-md">
        <div className="space-y-1 border-b border-border/70 p-5 pr-12">
          <SheetTitle className="text-lg font-semibold">
            {t('smsCampaigns.people.title')}
            {data ? <span className="ml-2 text-muted-foreground tabular-nums">{formatNumber(data.total)}</span> : null}
          </SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            {audienceLabel(audience)} · {t('smsCampaigns.people.hint')}
          </SheetDescription>
        </div>
        {isLoading ? (
          <LoadingState />
        ) : !people.length ? (
          <p className="p-5 text-sm text-muted-foreground">{t('smsCampaigns.people.empty')}</p>
        ) : (
          <ul className="divide-y divide-border/70">
            {people.map((p) => (
              <li key={p.id}>
                <Link
                  to={`/customers/${p.id}`}
                  className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium group-hover:text-primary">{p.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="size-3" aria-hidden />
                        {p.phone}
                      </span>
                      {p.consentAt ? (
                        <span>
                          · {t('smsCampaigns.people.since', { when: formatDate(p.consentAt) })}
                          {p.consentSource ? `, ${t(`smsCampaigns.people.source.${p.consentSource}`)}` : ''}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {more > 0 ? (
          <p className="border-t border-border/70 p-5 text-xs text-muted-foreground">
            {t('smsCampaigns.people.more', { count: more, shown: people.length })}
          </p>
        ) : null}
        <div className="border-t border-border/70 p-5">
          <Link to="/customers?promoSms=yes" className="text-sm font-medium text-primary hover:underline">
            {t('smsCampaigns.people.allConsented')} →
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
