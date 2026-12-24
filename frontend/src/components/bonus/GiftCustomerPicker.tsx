import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, Search, UserRoundSearch } from 'lucide-react';
import { api, queryKeys } from '@/api';
import type { PaginatedResponse } from '@/api/types';
import { LoadingState, UserAvatar } from '@/components/common';
import { Button } from '@/components/ui/button';
import { DialogBody } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTranslation } from '@/i18n';
import { formatPhoneDisplay } from '@/lib/phone';
import type { Customer } from '@/modules/customers';

const K = 'bonus.gift.dialog';
const LIMIT = 8;

export type GiftCustomer = { id: string; name: string; phone: string };

/**
 * «Bonus» sahifasidan sovg'a — avval kimga. HAMMA mijozlardan qidiradi:
 * «Kimda qancha bonus bor» ro'yxatida faqat bonusi borlar turadi, norozi
 * mijozda esa odatda bonus bo'lmaydi.
 */
export function GiftCustomerPicker({ onPick }: { onPick: (c: GiftCustomer) => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim());
  const params = { limit: LIMIT, ...(term ? { search: term } : {}) };
  const list = useQuery({
    queryKey: [...queryKeys.customers.all, 'gift-picker', params],
    queryFn: () => api.get<PaginatedResponse<Customer>>('/customers', { params }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];
  const more = (list.data?.meta.total ?? 0) > rows.length;

  return (
    <DialogBody className="space-y-3 pb-6">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          autoFocus
          className="pl-9"
          value={search}
          placeholder={t('bonus.page.search')}
          aria-label={t(`${K}.who`)}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {list.isLoading ? (
        <LoadingState bare />
      ) : !list.data ? (
        <div className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
          <p className="min-w-0 flex-1 basis-48">{t('bonus.gift.dialog.loadFailed')}</p>
          <Button size="sm" variant="outline" disabled={list.isFetching} onClick={() => void list.refetch()}>
            {t('promotions.loadFailed.retry')}
          </Button>
        </div>
      ) : !rows.length ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
          <UserRoundSearch className="size-8" aria-hidden />
          {t('bonus.page.notFound')}
        </div>
      ) : (
        <div>
          {term ? null : <p className="pb-1 text-xs font-medium text-muted-foreground">{t(`${K}.recent`)}</p>}
          <ul className="-mx-2">
            {rows.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onPick({ id: c.id, name: c.fullName, phone: c.phoneNumber })}
                  className="group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <UserAvatar fullName={c.fullName} className="size-9 shrink-0" fallbackClassName="bg-muted text-foreground" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block break-words font-medium">{c.fullName}</span>
                    <span className="block text-muted-foreground">{formatPhoneDisplay(c.phoneNumber)}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {term && more ? <p className="pt-2 text-xs text-muted-foreground">{t(`${K}.narrow`)}</p> : null}
        </div>
      )}
    </DialogBody>
  );
}
