import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Clock, MessageCircle, Phone } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { CallDialog } from '@/components/order-requests/request-parts';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { lowerFirst } from '@/modules/text/join-text';
import { myTodoSince, requestDisplayName, useMyTodo, type MyTodoRow, type OrderRequest } from '@/modules/order-requests';

const K = 'myLeads.todo';
const SHOWN = 5;
const ICON = { write: MessageCircle, call: Phone, open: Clock } as const;

const leadHref = ({ item, kind }: MyTodoRow) => `/order-requests?scope=mine&view=${kind}&id=${item.id}`;

/**
 * «Hozir qilish kerak» — operatorni kutayotgan mijozlar, har biri o'z tugmasi
 * bilan. Ro'yxat ham, sonlar ham «Murojaatlar → Meniki» dan: ikki joyda ikki
 * xil son chiqmaydi. Qo'ng'iroq o'sha sahifadagi oynaning o'zida yoziladi.
 */
export function MyTodoList() {
  const { t } = useTranslation();
  const { rows, open, unowned, now, isLoading } = useMyTodo();
  const [calling, setCalling] = useState<OrderRequest | null>(null);
  const shown = rows.slice(0, SHOWN);
  const more = open - shown.length;

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-base font-semibold">{t(`${K}.title`)}</h2>
        {open ? <span className="text-sm text-muted-foreground">{t(`${K}.total`, { count: open })}</span> : null}
      </div>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
        {isLoading ? (
          <LoadingState kind="data" />
        ) : (
          <>
            {shown.length ? (
              <ul className="divide-y divide-divider">
                {shown.map((row) => (
                  <TodoRow key={row.item.id} row={row} now={now} onCall={() => setCalling(row.item)} />
                ))}
              </ul>
            ) : (
              <p className="px-4 py-4 text-sm sm:px-5">{t(`${K}.none`)}</p>
            )}
            {more > 0 || unowned > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider px-4 py-3 text-sm sm:px-5">
                <span className="text-muted-foreground">
                  {[
                    more > 0 ? t(`${K}.${shown.length ? 'more' : 'openOnly'}`, { count: more }) : null,
                    unowned > 0 ? t(`${K}.unowned`, { count: unowned }) : null,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                </span>
                <Button asChild variant="outline" className="max-sm:w-full">
                  <Link to={`/order-requests?scope=${more > 0 ? 'mine' : 'unowned'}`}>
                    {t(`${K}.openAll`)}
                    <ChevronRight aria-hidden />
                  </Link>
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
      {calling ? <CallDialog request={calling} onClose={() => setCalling(null)} /> : null}
    </section>
  );
}

function TodoRow({ row, now, onCall }: { row: MyTodoRow; now: number; onCall: () => void }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { item, kind, action } = row;
  const late = kind !== 'later';
  const since = myTodoSince(row);
  const time = since
    ? formatDurationMinutes(Math.max(1, Math.round((now - new Date(since).getTime()) / 60_000)), t)
    : '';
  const at = item.callbackAt ? lowerFirst(formatDateTime(item.callbackAt)) : '';
  const Icon = kind === 'later' ? Clock : ICON[action];
  const known = ['instagram', 'bot_chat', 'telegram', 'missed_call'].includes(item.source);
  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3.5 sm:flex-nowrap sm:px-5">
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-lg',
          late ? 'bg-red-500/10 text-red-700 dark:text-red-400' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-[15px] font-semibold leading-snug">{requestDisplayName(item, t)}</p>
        <p
          className={cn(
            'mt-0.5 break-words text-sm leading-snug',
            late ? 'font-medium text-red-700 dark:text-red-400' : 'text-muted-foreground',
          )}
        >
          {kind === 'waiting'
            ? t(`${K}.waiting.${known ? item.source : 'other'}`, { time })
            : t(`${K}.${kind}`, { at, time })}
        </p>
      </div>
      {action === 'call' ? (
        <Button className="max-sm:w-full" onClick={onCall}>
          <Phone aria-hidden />
          {t(`${K}.call`)}
        </Button>
      ) : (
        <Button asChild variant={action === 'write' ? 'default' : 'outline'} className="max-sm:w-full">
          <Link to={leadHref(row)}>
            {action === 'write' ? <MessageCircle aria-hidden /> : null}
            {t(`${K}.${action}`)}
          </Link>
        </Button>
      )}
    </li>
  );
}
