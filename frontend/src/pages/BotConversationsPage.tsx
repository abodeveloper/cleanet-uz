import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  MessagesSquare,
  Search,
  Settings2,
  UserRound,
} from 'lucide-react';
import { PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { formatDateValue } from '@/lib/format-date';
import { formatPhoneOrDash } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import {
  fallbackReplyKey,
  guestLabel,
  reasonKey,
  useBotConversation,
  useBotConversations,
  type BotConversationMessage,
  type BotConversationRow,
} from '@/modules/bot-conversations';

const K = 'botConversations';

/**
 * «AI suhbatlar» — mijoz botida AI bilan bo'lgan suhbatlar, MIJOZ bo'yicha
 * (foydalanuvchi bilan kelishilgan, 2026-11-18). Ilgari sozlamalar ichida
 * alohida savollar ro'yxati edi: kim yozgani va suhbat qanday davom etgani
 * ko'rinmasdi. Chapda suhbatlar (AI javob bera olmagani ajralib turadi),
 * o'ngda tanlangan suhbat Telegram'dagidek. Telefonda — ro'yxat yoki
 * suhbat, «Orqaga» bilan. Tanlov URL'da (`?chat=`).
 */
export function BotConversationsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const chatId = params.get('chat');
  const [search, setSearch] = useState('');
  const [onlyUnanswered, setOnlyUnanswered] = useState(false);
  const all = useBotConversations({ search });
  const list = useBotConversations({ search, unanswered: onlyUnanswered });
  const rows = (onlyUnanswered ? list.data : all.data) ?? [];
  const unansweredCount = (all.data ?? []).filter((r) => r.unanswered > 0).length;
  const selected = (all.data ?? []).find((r) => r.chatId === chatId) ?? null;
  const isAdmin = useAuthStore((s) => s.user?.role === 'company_admin');

  const open = (id: string | null) => {
    const p = new URLSearchParams(params);
    if (id) p.set('chat', id);
    else p.delete('chat');
    setParams(p, { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(`${K}.title`)}
        description={t(`${K}.subtitle`)}
        icon={MessagesSquare}
        action={
          isAdmin ? (
            <Button variant="outline" asChild>
              <Link to="/settings?tab=customer-bot&section=ai">
                <Settings2 className="size-4" />
                {t(`${K}.settings`)}
              </Link>
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {/* Ro'yxat — telefonda suhbat ochiq bo'lsa yashiriladi. */}
        <Card className={cn('flex flex-col overflow-hidden p-0', chatId && 'hidden lg:flex')}>
          <div className="space-y-3 border-b border-border/60 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(`${K}.search`)}
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Chip active={!onlyUnanswered} onClick={() => setOnlyUnanswered(false)}>
                {t(`${K}.filterAll`)} ({all.data?.length ?? 0})
              </Chip>
              <Chip active={onlyUnanswered} onClick={() => setOnlyUnanswered(true)}>
                {t(`${K}.filterUnanswered`)} ({unansweredCount})
              </Chip>
            </div>
          </div>
          {all.isLoading ? null : rows.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              {t(onlyUnanswered ? `${K}.emptyUnanswered` : `${K}.empty`)}
            </p>
          ) : (
            <ul className="max-h-[70vh] divide-y divide-border/60 overflow-y-auto">
              {rows.map((row) => (
                <ConversationItem
                  key={row.chatId}
                  row={row}
                  active={row.chatId === chatId}
                  onClick={() => open(row.chatId)}
                />
              ))}
            </ul>
          )}
        </Card>

        <Card className={cn('flex min-h-[28rem] flex-col overflow-hidden p-0', !chatId && 'hidden lg:flex')}>
          {chatId ? (
            <ChatView
              chatId={chatId}
              row={selected}
              showDetail={isAdmin}
              onBack={() => open(null)}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground">
              <MessagesSquare className="size-8 opacity-50" />
              <p className="text-sm">{t(`${K}.pick`)}</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-full px-3 py-1 text-sm font-medium transition-colors',
        active
          ? 'bg-primary/10 text-foreground ring-1 ring-primary/30'
          : 'text-muted-foreground ring-1 ring-border/60 hover:bg-muted/60',
      )}
    >
      {children}
    </button>
  );
}

function nameOf(row: BotConversationRow | null, chatId: string, t: (k: string) => string) {
  return row?.customerName?.trim() || `${t(`${K}.guest`)} ${guestLabel(chatId)}`;
}

function ConversationItem({
  row,
  active,
  onClick,
}: {
  row: BotConversationRow;
  active: boolean;
  onClick: () => void;
}) {
  const { t, locale } = useTranslation();
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'flex w-full items-start gap-3 px-3 py-3 text-left transition-colors',
          active ? 'bg-primary/10' : 'hover:bg-muted/50',
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <UserRound className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {nameOf(row, row.chatId, t)}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatDateValue(row.lastAt, locale, { withTime: true })}
            </span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {row.lastQuestion}
            </span>
            {row.unanswered > 0 ? (
              <span
                className="flex shrink-0 items-center gap-1 text-xs text-amber-700 dark:text-amber-400"
                title={t(`${K}.unansweredHint`)}
              >
                <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />
                {row.unanswered}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
}

function ChatView({
  chatId,
  row,
  showDetail,
  onBack,
}: {
  chatId: string;
  row: BotConversationRow | null;
  showDetail: boolean;
  onBack: () => void;
}) {
  const { t, locale } = useTranslation();
  const { data, isLoading } = useBotConversation(chatId);
  return (
    <>
      <div className="flex items-center gap-3 border-b border-border/60 p-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label={t(`${K}.back`)}
          onClick={onBack}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{nameOf(row, chatId, t)}</p>
          <p className="truncate text-xs text-muted-foreground">
            {row?.customerPhone
              ? formatPhoneOrDash(row.customerPhone)
              : t(`${K}.guestHint`)}
          </p>
        </div>
        {row?.customerId ? (
          <Button variant="outline" size="sm" asChild>
            <Link to={`/customers/${row.customerId}`}>{t(`${K}.openCustomer`)}</Link>
          </Button>
        ) : null}
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto bg-muted/20 p-4">
        {isLoading ? null : (data ?? []).map((m) => (
          <MessagePair
            key={m.id}
            message={m}
            when={formatDateValue(m.createdAt, locale, { withTime: true })}
            showDetail={showDetail}
          />
        ))}
      </div>
      <p className="border-t border-border/60 px-4 py-2 text-xs text-muted-foreground">
        {t(`${K}.footnote`)}
      </p>
    </>
  );
}

function MessagePair({
  message,
  when,
  showDetail,
}: {
  message: BotConversationMessage;
  when: string;
  showDetail: boolean;
}) {
  const { t } = useTranslation();
  const fallback = fallbackReplyKey(message.outcome);
  const reason = reasonKey(message.detail);
  return (
    <div className="space-y-2">
      <div className="flex justify-start">
        <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-card px-3 py-2 text-sm shadow-sm ring-1 ring-border/50">
          <p className="whitespace-pre-wrap">{message.question}</p>
          <p className="mt-1 text-right text-[11px] text-muted-foreground">{when}</p>
        </div>
      </div>
      <div className="flex justify-end">
        {fallback ? (
          <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-amber-50 px-3 py-2 text-sm ring-1 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
              {t(`${K}.notAnswered`)}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {t(`${K}.botSent`)}: «{t(fallback)}»
            </p>
            {reason ? (
              <p className="mt-1 text-xs text-muted-foreground">{t(reason)}</p>
            ) : null}
            {showDetail && message.detail ? (
              <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground/80">
                {message.detail}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary/10 px-3 py-2 text-sm">
            <p className="whitespace-pre-wrap">{message.answer}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{t(`${K}.aiLabel`)}</p>
          </div>
        )}
      </div>
    </div>
  );
}
