import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import { DetailSection, FilterCountChips, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { formatPhoneDisplay } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { usePromoCampaignRecipients, type PromoRecipientGroup } from '@/modules/promo-sms';

const TABS = ['all', 'delivered', 'failed', 'notSent'] as const;
type Tab = (typeof TABS)[number];

const TONE: Record<PromoRecipientGroup, string> = {
  delivered: 'bg-primary/10 text-primary',
  failed: 'bg-destructive/10 text-destructive',
  waiting: 'bg-muted text-muted-foreground',
  notSent: 'bg-muted text-muted-foreground',
};

/**
 * «Kimlarga yuborildi» — har oluvchi: ism, telefon, holat va vaqt yoki sabab
 * (owner 2026-12-06: «aynan kimlarga yuborilgani yoki yuborilmaganini
 * topolmadim»). Tab sonlari jo'natmaning o'zi haqida, qidiruvga bog'liq emas.
 * Ism mijoz kartasiga olib boradi.
 */
export function CampaignRecipients({ id, live }: { id: string; live: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim());
  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = usePromoCampaignRecipients(id, tab, q, live);
  const first = data?.pages[0];
  const counts = first?.counts;
  const people = data?.pages.flatMap((p) => p.people) ?? [];
  const matched = first?.matched ?? 0;
  const R = 'smsCampaigns.recipients';
  if (counts && counts.all === 0) return null;
  return (
    <DetailSection icon={Users} title={t(`${R}.title`)} description={t(`${R}.hint`)}>
      <div className="space-y-3">
        {/* Filtr — boshqa ro'yxatlardagi `FilterCountChips` andozasi (owner 2026-12-06: «qora nega»). */}
        <FilterCountChips
          items={TABS.map((k) => ({ value: k, label: t(`${R}.tab.${k}`), count: counts ? counts[k] : undefined }))}
          activeValue={tab}
          onSelect={(v) => setTab(v as Tab)}
        />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('smsCampaigns.people.search')}
            aria-label={t('smsCampaigns.people.search')}
            className="pl-9"
          />
        </div>
        {isLoading ? (
          <LoadingState />
        ) : !people.length ? (
          <p className="py-3 text-sm text-muted-foreground">{t(`${R}.empty`)}</p>
        ) : (
          <ul className="divide-y">
            {people.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <div className="min-w-0 flex-1">
                  <Link to={`/customers/${p.customerId}`} className="text-sm font-medium hover:text-primary">
                    {p.name}
                  </Link>{' '}
                  <span className="text-sm tabular-nums text-muted-foreground">{formatPhoneDisplay(p.phone)}</span>
                </div>
                <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', TONE[p.group])}>
                  {t(`${R}.status.${p.group}`)}
                </span>
                <span className="w-44 text-right text-xs text-muted-foreground max-sm:w-auto">
                  {p.reason ? t(`${R}.reason.${p.reason}`) : p.at ? formatDateTime(p.at) : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
        {people.length > 0 && matched > people.length ? (
          <div className="flex flex-wrap items-center gap-3 border-t pt-3">
            <Button variant="outline" size="sm" disabled={isFetchingNextPage || !hasNextPage} onClick={() => fetchNextPage()}>
              {t(`${R}.more`)}
            </Button>
            <span className="text-xs text-muted-foreground">
              {t(`${R}.shown`, { shown: formatNumber(people.length), total: formatNumber(matched) })}
            </span>
          </div>
        ) : null}
      </div>
    </DetailSection>
  );
}
