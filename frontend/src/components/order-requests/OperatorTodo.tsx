import { useState } from 'react';
import { ChevronRight, CircleCheck, MessageCircle, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { LeadAvatar } from '@/components/order-requests/LeadAvatar';
import { CallDialog } from '@/components/order-requests/request-parts';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import {
  minutesLeft,
  myTodoSince,
  requestDisplayName,
  requestPreview,
  waitTone,
  type MyTodoRow,
  type OrderRequest,
  type useMyTodo,
} from '@/modules/order-requests';
import { WAIT_TONE } from '@/modules/order-requests/utils/inbox-row-state';
import { lowerFirst } from '@/modules/text/join-text';
import { useAuthStore } from '@/stores/auth-store';

const K = 'operatorHome.todo';
/** Har guruhda shuncha; qolgani «Murojaatlar» da. */
const SHOWN = 6;

/**
 * Operatorning asosiy ishi bosh sahifada (egasi, 2026-12-26): kim kutyapti, qancha
 * vaqtdan beri va bitta tugma. Avval o'ziniki, keyin hech kim olmagani. Ilgari bu
 * ro'yxat «Natijalarim» ichida edi — hisobotdan ish qidirilmaydi. Qo'ng'iroq
 * «Murojaatlar» dagi oynaning o'zida yoziladi.
 */
export function OperatorTodo({ data }: { data: ReturnType<typeof useMyTodo> }) {
  const { t } = useTranslation();
  const [calling, setCalling] = useState<OrderRequest | null>(null);
  const { mine, unowned, today, todo, now, isLoading } = data;
  const groups = [
    { key: 'mine', scope: 'mine', rows: mine, total: todo.mine },
    { key: 'unowned', scope: 'unowned', rows: unowned, total: todo.unowned },
    { key: 'today', scope: 'mine', rows: today, total: today.length },
  ].filter((g) => g.rows.length);
  const need = todo.mine + todo.unowned;
  return (
    <section className="space-y-3">
      {need ? (
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 className="text-base font-semibold">{t(`${K}.title`)}</h2>
          <span className="text-[13px] text-muted-foreground">{t(`${K}.count`, { count: need })}</span>
        </div>
      ) : null}
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
      {isLoading ? (
        <LoadingState kind="data" />
      ) : groups.length ? (
        groups.map((g) => (
          <section key={g.key} className="border-divider [&+&]:border-t">
            <h3 className="flex flex-wrap items-baseline gap-x-2 border-b border-divider bg-muted/40 px-4 py-2.5 text-sm font-semibold sm:px-5">
              {t(`${K}.${g.key}.title`)}
              <span className="font-normal text-muted-foreground">{t(`${K}.${g.key}.hint`, { count: g.total })}</span>
            </h3>
            <ul className="divide-y divide-divider">
              {g.rows.slice(0, SHOWN).map((row) => (
                <TodoRow
                  key={row.item.id}
                  row={row}
                  scope={g.scope}
                  now={now}
                  onCall={() => setCalling(row.item)}
                />
              ))}
            </ul>
            {g.total > SHOWN ? (
              <Link
                to={`/order-requests?scope=${g.scope}`}
                className="flex items-center justify-center gap-1 border-t border-divider px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/40"
              >
                {t(`${K}.more`, { count: g.total - SHOWN })}
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            ) : null}
          </section>
        ))
      ) : (
        <p className="flex items-center gap-2.5 p-4 text-sm text-muted-foreground sm:px-5">
          <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
          {t(`${K}.none`)}
        </p>
      )}
      </div>
      {calling ? <CallDialog request={calling} onClose={() => setCalling(null)} /> : null}
    </section>
  );
}

function TodoRow({
  row,
  scope,
  now,
  onCall,
}: {
  row: MyTodoRow;
  scope: string;
  now: number;
  onCall: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const userId = useAuthStore((s) => s.user?.id);
  const { item, kind, action } = row;
  const name = requestDisplayName(item, t);
  const since = myTodoSince(row);
  const waited = since ? Math.max(1, Math.round((now - Date.parse(since)) / 60_000)) : 0;
  const time = formatDurationMinutes(waited, t);
  const at = item.callbackAt ? lowerFirst(formatDateTime(item.callbackAt)) : '';
  const tone = kind === 'due' ? 'late' : kind === 'waiting' ? waitTone(item.inbox, now) : 'ok';
  const wait =
    kind === 'later'
      ? t(`${K}.later`, { at })
      : kind === 'due'
        ? t(`${K}.due`, { at, time })
        : tone === 'soon'
          ? t(`${K}.left`, { time, left: formatDurationMinutes(minutesLeft(item.inbox.replyBy, now), t) })
          : t(`${K}.waits`, { time });
  // O'ziniki — yashil; hech kim olmagani va bugungi reja — oddiy: avval o'z ishi.
  const variant = scope === 'mine' && kind !== 'later' ? 'default' : 'outline';
  const href = `/order-requests?scope=${scope}&id=${item.id}`;
  const label = t(`${K}.${action}`);
  const Icon = action === 'call' ? Phone : MessageCircle;
  const inner = (
    <>
      <Icon aria-hidden />
      <span className="max-sm:sr-only">{label}</span>
    </>
  );
  const button = 'shrink-0 max-sm:size-11 max-sm:p-0 sm:min-w-40';
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:gap-3.5 sm:px-5">
      <Link to={href} className="flex min-w-0 flex-1 items-center gap-3 sm:gap-3.5">
        <LeadAvatar name={name} src={item.instagram?.profilePic ?? null} source={item.source} />
        <span className="flex min-w-0 flex-1 flex-col gap-x-4 lg:flex-row lg:items-center">
          <span className="min-w-0 flex-1">
            <span className="block break-words text-[15px] font-semibold leading-snug">{name}</span>
            <span className="block truncate text-sm text-muted-foreground">{requestPreview(item, userId, t)}</span>
          </span>
          <span className={cn('break-words text-[13px] leading-snug sm:text-sm lg:text-right', WAIT_TONE[tone])}>{wait}</span>
        </span>
      </Link>
      {action === 'call' ? (
        <Button variant={variant} className={button} aria-label={`${label}: ${name}`} onClick={onCall}>
          {inner}
        </Button>
      ) : (
        <Button asChild variant={variant} className={button}>
          <Link to={href} aria-label={`${label}: ${name}`}>
            {inner}
          </Link>
        </Button>
      )}
    </li>
  );
}
