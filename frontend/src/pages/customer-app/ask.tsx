import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Package, Phone, ShoppingBag, Tag, Wallet, type LucideIcon } from 'lucide-react';
import {
  customerAppApi,
  type CustomerAppAiAction,
  type CustomerAppAiChat,
  type CustomerAppAiEstimate,
  type CustomerAppAiMessage,
  type CustomerAppAiOrderDraft,
  type CustomerAppAiTurn,
} from '@/modules/customer-app';
import { putCalcDraft } from './calc-draft';
import { estimateToForm } from './ai-draft';
import { aiChatKey, useAiChat } from './ai-chat';
import { overviewKey } from './orders';
import { Retry, haptic, useApp, useBackButton } from './shared';
import { Hero, ScreenPortal, ScreenSkeleton } from './ui';

const ACTION: Record<CustomerAppAiAction, { key: string; icon: LucideIcon }> = {
  order: { key: 'customerApp.chat.action.order', icon: ShoppingBag },
  prices: { key: 'customerApp.chat.action.prices', icon: Tag },
  orders: { key: 'customerApp.chat.action.orders', icon: Package },
  pay: { key: 'customerApp.chat.action.pay', icon: Wallet },
  contact: { key: 'customerApp.chat.action.contact', icon: Phone },
};

/** Javob ostida — tugma va (buyurtma bo'lsa) forma qoralamasi. */
type Extra = {
  actions: CustomerAppAiAction[];
  order: CustomerAppAiOrderDraft | null;
  estimate: CustomerAppAiEstimate | null;
};

const SUGGESTIONS = ['customerApp.chat.suggest.prices', 'customerApp.chat.suggest.status', 'customerApp.chat.suggest.pickup'] as const;

const timeOf = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 5 * 3_600_000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

/**
 * Kabinet AI suhbati — faqat BRAUZERDA (Telegram ichida «Savol berish» bot
 * suhbatiga qaytaradi: suhbat bitta joyda). Mijoz boti bilan bir AI va bir
 * qoida (`KabinetAiChatService`); javob ostidagi tugmalar Kabinetning o'z
 * ekranlariga olib boradi, «Buyurtma berish» formani AI yig'gan narsa bilan
 * ochadi. Operator bu suhbatni «Murojaatlar» da ko'radi va qo'ng'iroq qiladi
 * — bu yerga yozmaydi (brauzerga push yo'q).
 */
export function AskScreen() {
  const { t, locale, go, webApp, web, guest } = useApp();
  const qc = useQueryClient();
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useAiChat(!!web && !guest);
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    enabled: !guest,
  });
  const [text, setText] = useState('');
  const [pending, setPending] = useState<CustomerAppAiMessage | null>(null);
  const [notice, setNotice] = useState<CustomerAppAiTurn['status'] | 'error' | null>(null);
  // Faqat shu ochilishda kelgan javoblarning tugmalari (tarixda — eskirgan bo'lishi mumkin).
  const [extras, setExtras] = useState<Record<string, Extra>>({});
  const endRef = useRef<HTMLDivElement>(null);
  // Yuborilgan xabarning vaqtinchalik kaliti (server javobigacha).
  const seq = useRef(0);

  // Mehmon yoki Telegram ichida — bu ekran yo'q (aloqa sahifasi).
  useEffect(() => {
    if (guest || !web || data?.enabled === false) go('contact');
  }, [guest, web, data?.enabled, go]);

  const count = (data?.messages.length ?? 0) + (pending ? 1 : 0) + (notice ? 1 : 0);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  const send = async (raw: string) => {
    const body = raw.trim();
    if (!body || pending) return;
    haptic(webApp, 'tap');
    const mine: CustomerAppAiMessage = { id: `me-${++seq.current}`, from: 'me', text: body, at: new Date().toISOString() };
    setText('');
    setNotice(null);
    setPending(mine);
    try {
      const turn = await customerAppApi.aiAsk(body, locale);
      qc.setQueryData<CustomerAppAiChat>(aiChatKey, (d) =>
        d ? { ...d, messages: [...d.messages, mine, ...(turn.message ? [turn.message] : [])] } : d,
      );
      if (turn.message && (turn.actions.length || turn.order)) {
        const id = turn.message.id;
        setExtras((x) => ({ ...x, [id]: { actions: turn.actions, order: turn.order, estimate: turn.estimate } }));
      }
      if (turn.status !== 'answered') setNotice(turn.status);
      // Murojaat yoki so'rov holati o'zgargan bo'lishi mumkin — bosh sahifa yangilansin.
      void qc.invalidateQueries({ queryKey: overviewKey(locale) });
    } catch {
      setText(body);
      setNotice('error');
    } finally {
      setPending(null);
    }
  };

  const act = (a: CustomerAppAiAction, extra: Extra) => {
    haptic(webApp, 'tap');
    if (a === 'order') {
      // Kabinet formasi — mijoz tekshirib yuboradi (bot bilan bir yo'l).
      const { order, estimate } = extra;
      const form = estimateToForm(estimate);
      const ids = [...new Set([...(order?.serviceIds ?? []), ...(estimate ? [estimate.serviceId] : [])])];
      putCalcDraft({
        serviceIds: ids,
        sizes: form.sizes,
        counts: form.counts,
        mode: order?.mode ?? null,
        when: order?.when ?? 'agree',
        comment: order?.comment ?? null,
      });
      go('new?from_calc=1');
      return;
    }
    go(a === 'prices' ? 'prices' : a === 'orders' ? 'orders' : a === 'pay' ? '' : 'contact');
  };

  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const messages = [...data.messages, ...(pending ? [pending] : [])];
  const company = overview?.company.name ?? '';

  return (
    <div className="flex min-h-dvh flex-col">
      <Hero className="pb-12">
        <h1 className="text-[24px] font-extrabold tracking-tight">{company || t('customerApp.chat.title')}</h1>
        <p className="mt-1 text-[13.5px] text-white/85">{t('customerApp.chat.subtitle')}</p>
      </Hero>
      <div className="relative z-10 mx-auto -mt-4 w-full max-w-lg flex-1 space-y-2.5 px-4 pb-36">
        {/* Salom — saqlanmaydi, har ochilishda (bo'sh suhbatda nima yozishni aytadi). */}
        <Bubble from="ai" text={t('customerApp.chat.hello')} />
        {messages.map((m) => (
          <div key={m.id} className="space-y-2">
            <Bubble from={m.from} text={m.text} time={timeOf(m.at)} />
            {extras[m.id]?.actions.length ? (
              <div className="flex flex-wrap gap-2 pl-1">
                {extras[m.id].actions.map((a) => {
                  const { key, icon: Icon } = ACTION[a];
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => act(a, extras[m.id])}
                      className="ca-press flex h-10 items-center gap-1.5 rounded-[12px] px-3.5 text-[14px] font-bold"
                      style={
                        a === 'order'
                          ? { background: 'var(--accent)', color: '#fff' }
                          : { background: 'var(--card)', color: 'var(--accent)', boxShadow: 'var(--shadow)' }
                      }
                    >
                      <Icon className="size-4" />
                      {t(key)}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ))}
        {pending ? <Typing label={t('customerApp.chat.typing')} /> : null}
        {notice ? (
          <p className="mx-auto max-w-[90%] rounded-[14px] px-3.5 py-2.5 text-center text-[13.5px] leading-snug text-(--muted)" style={{ background: 'var(--card-2)' }}>
            {t(`customerApp.chat.notice.${notice}`)}
          </p>
        ) : null}
        {messages.length === 0 && !pending ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {SUGGESTIONS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => void send(t(k))}
                className="ca-press h-9 rounded-full px-3.5 text-[13.5px] font-bold"
                style={{ background: 'var(--card)', boxShadow: 'var(--shadow)' }}
              >
                {t(k)}
              </button>
            ))}
          </div>
        ) : null}
        {/* Pastki yozish maydoni ostida qolmasin — surishda shuncha joy qoldiriladi. */}
        <div ref={endRef} className="scroll-mb-32" />
      </div>
      {/* Yozish maydoni ekranga bog'lanadi — `Reveal` ichida qolib ketmasin. */}
      <ScreenPortal>
        <form
          className="fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(env(safe-area-inset-bottom),12px)]"
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <div className="mx-auto flex max-w-lg items-end gap-2 rounded-[18px] bg-(--card) p-2" style={{ boxShadow: '0 16px 36px -14px rgba(11,60,100,.4), 0 0 0 1px var(--line)' }}>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 1000))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send(text);
                }
              }}
              rows={1}
              placeholder={t('customerApp.chat.placeholder')}
              aria-label={t('customerApp.chat.placeholder')}
              className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-(--muted)"
            />
            <button
              type="submit"
              disabled={!text.trim() || !!pending}
              aria-label={t('customerApp.chat.send')}
              className="ca-press flex size-10 shrink-0 items-center justify-center rounded-[12px] text-white disabled:opacity-40"
              style={{ background: 'var(--accent)' }}
            >
              <ArrowUp className="size-5" strokeWidth={2.6} />
            </button>
          </div>
        </form>
      </ScreenPortal>
    </div>
  );
}

function Bubble({ from, text, time }: { from: CustomerAppAiMessage['from']; text: string; time?: string }) {
  const me = from === 'me';
  return (
    <div className={me ? 'flex justify-end' : 'flex justify-start'}>
      <div
        className="max-w-[86%] whitespace-pre-wrap break-words rounded-[16px] px-3.5 py-2.5 text-[15px] leading-snug"
        style={
          me
            ? { background: 'var(--accent)', color: '#fff', borderBottomRightRadius: 6 }
            : { background: 'var(--card)', boxShadow: 'var(--shadow)', borderBottomLeftRadius: 6 }
        }
      >
        {text}
        {time ? (
          <span className={me ? 'mt-1 block text-right text-[11px] text-white/75' : 'mt-1 block text-right text-[11px] text-(--muted)'}>
            {time}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Typing({ label }: { label: string }) {
  return (
    <div className="flex justify-start">
      <div className="flex items-center gap-2 rounded-[16px] bg-(--card) px-3.5 py-2.5 text-[13.5px] text-(--muted) shadow-(--shadow)">
        <span className="flex gap-1" aria-hidden>
          {[0, 150, 300].map((d) => (
            <span key={d} className="size-1.5 animate-bounce rounded-full bg-(--muted)" style={{ animationDelay: `${d}ms` }} />
          ))}
        </span>
        {label}
      </div>
    </div>
  );
}
