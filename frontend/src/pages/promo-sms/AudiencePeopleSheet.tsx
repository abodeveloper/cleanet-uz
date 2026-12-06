import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Search } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { formatPhoneDisplay } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { PROMO_EXCLUDE_MAX, usePromoAudiencePeople, usePromoMonthlyMax, type PromoAudience } from '@/modules/promo-sms';
import { useAudienceLabel } from './promo-sms-parts';

/**
 * «N kishiga boradi» ortidagi odamlar. Belgi olib tashlansa — odam shu
 * jo'natmadan chiqadi (owner 2026-12-06: «hamma rozilarga, lekin qaysinidir
 * chiqarib tashlashim kerak»). Server son va narxni chiqarilganlarsiz
 * hisoblaydi (`audience.exclude`); ro'yxat ularni ham ko'rsatadi, belgisiz —
 * adashib chiqarilgani qaytariladi. Qidiruv ism yoki telefon bo'yicha (server).
 * Rejected: qatorni mijoz kartasiga havola qilish — bosish «chiqarish»mi yoki
 * «ochish»mi bilinmasdi; karta — pastdagi «Barcha rozi mijozlar» orqali.
 */
export function AudiencePeopleSheet({
  audience,
  recipients,
  open,
  onOpenChange,
  onExcludeChange,
}: {
  audience: PromoAudience;
  /** Server hisoblagan oluvchilar soni (chiqarilganlarsiz). */
  recipients: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExcludeChange: (exclude: string[]) => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim());
  const { data, isLoading } = usePromoAudiencePeople(audience, open, q);
  const people = data?.people ?? [];
  const capped = data?.capped ?? [];
  const monthlyMax = usePromoMonthlyMax();
  const more = data ? data.total - people.length : 0;
  const excluded = new Set(audience.exclude ?? []);
  const full = excluded.size >= PROMO_EXCLUDE_MAX;

  const toggle = (id: string) => {
    const next = new Set(excluded);
    if (next.has(id)) next.delete(id);
    else if (!full) next.add(id);
    onExcludeChange([...next]);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 bg-card p-0 text-foreground sm:max-w-md">
        <div className="space-y-3 border-b p-5">
          <div className="space-y-0.5 pr-8">
            <SheetTitle className="text-lg font-semibold">{t('smsCampaigns.people.title')}</SheetTitle>
            <SheetDescription className="text-sm text-muted-foreground">{audienceLabel(audience)}</SheetDescription>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('smsCampaigns.people.search')}
              className="pl-9"
              aria-label={t('smsCampaigns.people.search')}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {isLoading ? (
            <LoadingState />
          ) : !people.length ? (
            <p className={cn('p-5 text-sm text-muted-foreground', capped.length > 0 && 'hidden')}>
              {q ? t('smsCampaigns.people.notFound') : t('smsCampaigns.people.empty')}
            </p>
          ) : (
            <ul className="divide-y">
              {people.map((p) => {
                const out = excluded.has(p.id);
                return (
                  <li key={p.id}>
                    <label
                      className={cn(
                        'flex cursor-pointer items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40',
                        out && 'text-muted-foreground',
                      )}
                    >
                      <Checkbox
                        checked={!out}
                        disabled={!out ? full : false}
                        onCheckedChange={() => toggle(p.id)}
                        aria-label={p.name}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className={cn('truncate text-sm font-medium', out && 'line-through')}>{p.name}</span>
                          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                            {formatPhoneDisplay(p.phone)}
                          </span>
                        </span>
                        {p.consentAt ? (
                          <span className="block text-xs text-muted-foreground">
                            {t('smsCampaigns.people.since', { when: formatDate(p.consentAt).toLowerCase() })}
                            {p.consentSource ? `, ${t(`smsCampaigns.people.source.${p.consentSource}`)}` : ''}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {/* Chegaradagilar — alohida, belgilab bo'lmaydi (owner 2026-12-06:
              «chegarada turganlari qaysilar?»). Qoida: 30 kunda ko'pi bilan 2 ta. */}
          {capped.length ? (
            <div className="border-t">
              <div className="bg-muted/40 px-5 py-2.5">
                <p className="text-xs font-semibold text-foreground">
                  {t('smsCampaigns.people.cappedTitle', { count: formatNumber(capped.length) })}
                </p>
                <p className="text-xs text-muted-foreground">{t('smsCampaigns.people.cappedHint', { max: monthlyMax })}</p>
              </div>
              <ul className="divide-y">
                {capped.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-muted-foreground">
                    <Clock className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium text-foreground/80">{p.name}</span>
                        <span className="shrink-0 text-sm tabular-nums">{formatPhoneDisplay(p.phone)}</span>
                      </span>
                      {p.nextAt ? (
                        <span className="block text-xs">
                          {t('smsCampaigns.people.cappedUntil', { when: formatDate(p.nextAt).toLowerCase() })}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {more > 0 ? (
            <p className="border-t px-5 py-3 text-xs text-muted-foreground">
              {t('smsCampaigns.people.moreSearch', { count: more })}
            </p>
          ) : null}
          <div className="border-t px-5 py-3">
            <Link to="/customers?promoSms=yes" className="text-sm font-medium text-primary hover:underline">
              {t('smsCampaigns.people.allConsented')} →
            </Link>
          </div>
        </div>

        {/* Natija doim ko'rinadi: nechta kishiga boradi va nechtasi chiqarildi. */}
        <div className="flex items-center gap-3 border-t p-4 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold tabular-nums">
              {t('smsCampaigns.steps.recipients', { count: recipients })}
            </p>
            {excluded.size > 0 ? (
              <button
                type="button"
                onClick={() => onExcludeChange([])}
                className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              >
                {t('smsCampaigns.people.excluded', { count: formatNumber(excluded.size) })} ·{' '}
                {t('smsCampaigns.people.restore')}
              </button>
            ) : null}
            {full ? <p className="text-xs text-muted-foreground">{t('smsCampaigns.people.max', { count: PROMO_EXCLUDE_MAX })}</p> : null}
          </div>
          <Button onClick={() => onOpenChange(false)}>{t('smsCampaigns.people.done')}</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
