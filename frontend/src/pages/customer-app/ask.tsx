import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowUp, Check, Loader2, Mic, Package, Phone, ShoppingBag, Sparkles, Tag, Wallet, X, type LucideIcon } from 'lucide-react';
import {
  customerAppApi,
  type CustomerAppAiAction,
  type CustomerAppAiChat,
  type CustomerAppAiEstimate,
  type CustomerAppAiMessage,
  type CustomerAppAiOrderDraft,
} from '@/modules/customer-app';
import { cn } from '@/lib/utils';
import { formatVoiceElapsed, useVoiceRecorder } from '@/lib/use-voice-recorder';
import { putCalcDraft } from './calc-draft';
import { addonsToForm, estimateToForm } from './ai-draft';
import { NO_WAIT, aiChatKey, aiWaitKey, useAiChat, useAiWait, withQuestion, type AiWait } from './ai-chat';
import { keepSums, parseAiText, suggestionsFor } from './ai-text';
import { overviewKey } from './orders';
import { Retry, dayLabel, haptic, useApp, useBackButton } from './shared';
import { ScreenPortal, ScreenSkeleton } from './ui';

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
  // Brauzerda «orqaga» — chatning o'z sarlavhasida (umumiy qator emas);
  // Telegram ichida — uning o'z tugmasi.
  useBackButton(back, !web);
  const { data, isError, refetch } = useAiChat(!!web && !guest);
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    enabled: !guest,
  });
  const { failed, pending, notice } = useAiWait();
  // Yozilayotgan matn keshda EMAS: kesh kechikib yangilanadi, kursor sakrardi.
  const [typed, setTyped] = useState('');
  const text = typed || failed;
  const setWait = (patch: Partial<AiWait>) =>
    qc.setQueryData<AiWait>(aiWaitKey, (w) => ({ ...(w ?? NO_WAIT), ...patch }));
  // Faqat shu ochilishda kelgan javoblarning tugmalari (tarixda — eskirgan bo'lishi mumkin).
  const [extras, setExtras] = useState<Record<string, Extra>>({});
  const endRef = useRef<HTMLDivElement>(null);

  // Mehmon yoki Telegram ichida — bu ekran yo'q (aloqa sahifasi).
  useEffect(() => {
    if (guest || !web || data?.enabled === false) go('contact');
  }, [guest, web, data?.enabled, go]);

  // Mikrofon yubormaydi — matn yozish maydoniga tushadi: noto'g'ri
  // eshitilgan o'lchamni mijoz ko'rib tuzatadi.
  const voice = useVoiceRecorder(
    (blob) => customerAppApi.aiVoice(blob, locale),
    (said) => {
      setWait({ failed: '' });
      setTyped((now) => [now.trim(), said].filter(Boolean).join(' ').slice(0, 1000));
    },
  );
  const recording = voice.phase === 'recording';
  const hearing = voice.phase === 'transcribing';

  const count = (data?.messages.length ?? 0) + (pending ? 1 : 0) + (notice ? 1 : 0);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  const send = async (raw: string) => {
    const body = raw.trim();
    if (!body || pending) return;
    haptic(webApp, 'tap');
    const at = new Date().toISOString();
    const mine: CustomerAppAiMessage = { id: `me-${at}`, from: 'me', text: body, at };
    setTyped('');
    setWait({ failed: '', notice: null, pending: mine });
    try {
      const turn = await customerAppApi.aiAsk(body, locale);
      qc.setQueryData<CustomerAppAiChat>(aiChatKey, (d) =>
        d
          ? {
              ...d,
              messages: [
                ...withQuestion(d.messages, mine).filter((m) => m.id !== turn.message?.id),
                ...(turn.message ? [turn.message] : []),
              ],
            }
          : d,
      );
      if (turn.message && (turn.actions.length || turn.order)) {
        const id = turn.message.id;
        setExtras((x) => ({ ...x, [id]: { actions: turn.actions, order: turn.order, estimate: turn.estimate } }));
      }
      setWait({ pending: null, notice: turn.status === 'answered' ? null : turn.status });
      // Murojaat yoki so'rov holati o'zgargan bo'lishi mumkin — bosh sahifa yangilansin.
      void qc.invalidateQueries({ queryKey: overviewKey(locale) });
    } catch {
      setWait({ pending: null, notice: 'error', failed: body });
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
        express: order?.express,
        addons: addonsToForm(order?.addons),
      });
      go('new?from_calc=1');
      return;
    }
    go(a === 'prices' ? 'prices' : a === 'orders' ? 'orders' : a === 'pay' ? '' : 'contact');
  };

  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const messages = pending ? withQuestion(data.messages, pending) : data.messages;
  const company = overview?.company.name ?? '';
  const phone = overview?.company.phone ?? null;
  // Tugmalar: shu ochilishda kelgan javoblar + server saqlagan oxirgi javob.
  const allExtras: Record<string, Extra> = { ...Object.fromEntries(data.messages.filter((m) => m.extra).map((m) => [m.id, m.extra!])), ...extras };
  const estimateLabel = t('customerApp.chat.estimate');
  const suggestions = suggestionsFor(overview);

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Messenjerdagidek ixcham, qotirilgan sarlavha: ← · nom · 📞 (logotip
          yo'q — owner 2026-12-08; uning shakli har korxonada boshqa).
          Ilgari katta rangli blok edi — yuqoriga surilsa nom yo'qolardi,
          chatga o'xshamasdi (owner 2026-12-08). */}
      <header
        className="sticky top-0 z-30 px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-white"
        style={{ background: 'var(--brand)' }}
      >
        <div className="mx-auto flex h-[60px] max-w-lg items-center gap-2.5">
          {web ? (
            <button
              type="button"
              aria-label={t('customerApp.code.back')}
              onClick={back}
              className="ca-press flex size-10 shrink-0 items-center justify-center rounded-full"
            >
              <ArrowLeft className="size-5" />
            </button>
          ) : (
            <span className="w-2" />
          )}
          <span className="relative min-w-0 flex-1">
            <span className="block truncate text-[16px] font-bold leading-tight">{company || t('customerApp.chat.title')}</span>
            {/* Holat nom OSTIDA, oqimdan tashqarida: nom hech qachon
                qimirlamaydi. Ilgari qator oqimda ochilib, nomni tepaga surardi —
                silliq animatsiya bilan ham sakrash bo'lib ko'rindi (owner
                2026-12-08). Ekran o'quvchiga holatni pastdagi `Typing` aytadi. */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-full mt-0.5 truncate text-[12.5px] leading-4 text-white/80 transition-opacity duration-200 motion-reduce:transition-none"
              style={{ opacity: pending ? 1 : 0 }}
            >
              {t('customerApp.chat.typing')}…
            </span>
          </span>
          {phone ? (
            <a
              href={`tel:${phone}`}
              onClick={() => haptic(webApp, 'tap')}
              aria-label={t('customerApp.quick.call')}
              className="ca-press flex size-10 shrink-0 items-center justify-center rounded-full"
              style={{ background: 'rgba(255,255,255,.18)' }}
            >
              <Phone className="size-[18px]" />
            </a>
          ) : null}
        </div>
      </header>
      <div className="mx-auto w-full max-w-lg flex-1 space-y-2.5 px-4 pb-36 pt-4">
        {/* Salom — saqlanmaydi, har ochilishda (bo'sh suhbatda nima yozishni aytadi). */}
        <Bubble from="ai" text={t('customerApp.chat.hello')} estimateLabel={estimateLabel} />
        {messages.map((m, i) => (
          // `space-y` joyni OLDINGI elementning pastidan beradi — guruhda o'sha qisqaradi.
          <div key={m.id} className={cn('space-y-2.5', messages[i + 1] && joined(m, messages[i + 1]) && 'mb-[3px]!')}>
            {i === 0 || dayKey(messages[i - 1].at) !== dayKey(m.at) ? (
              <p className="flex justify-center pt-1">
                <span className="rounded-full bg-(--card-2) px-3 py-1 text-[12px] font-semibold text-(--muted)">
                  {dayTitle(m.at, locale, t)}
                </span>
              </p>
            ) : null}
            <Bubble
              from={m.from}
              text={m.text}
              time={timeOf(m.at)}
              joined={joined(messages[i - 1], m)}
              estimateLabel={estimateLabel}
              // Tugmalar javob kartasining O'ZIDA (Telegram'dagidek): ilgari
              // karta ostida alohida turardi va chetlari kartaga to'g'ri
              // kelmasdi (owner 2026-12-08).
              footer={
                allExtras[m.id]?.actions.length ? (
                  <div className="mt-2.5 flex flex-col gap-1.5">
                    {allExtras[m.id].actions.map((a) => {
                      const { key, icon: Icon } = ACTION[a];
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => act(a, allExtras[m.id])}
                          className="ca-press flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] px-3 text-[14px] font-bold"
                          style={
                            a === 'order'
                              ? { background: 'var(--accent)', color: '#fff' }
                              : { background: 'var(--accent-soft)', color: 'var(--accent)' }
                          }
                        >
                          <Icon className="size-4" />
                          {t(key)}
                        </button>
                      );
                    })}
                  </div>
                ) : null
              }
            />
          </div>
        ))}
        {pending ? <Typing label={t('customerApp.chat.typing')} /> : null}
        {notice ? (
          <div className="mx-auto max-w-[90%] rounded-[18px] px-3.5 py-2.5 text-center text-[13.5px] leading-snug text-(--muted)" style={{ background: 'var(--card-2)' }}>
            <p>{t(`customerApp.chat.notice.${notice}`)}</p>
            {/* Chegara — yo'l berk emas: raqamni «Aloqa» dan qidirmasin. */}
            {notice === 'limit' && phone ? (
              <a
                href={`tel:${phone}`}
                onClick={() => haptic(webApp, 'tap')}
                className="ca-press mt-2.5 flex h-10 items-center justify-center gap-1.5 rounded-[10px] text-[14px] font-bold"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Phone className="size-4" />
                {t('customerApp.contact.callMain')}
              </a>
            ) : null}
          </div>
        ) : null}
        {messages.length === 0 && !pending ? (
          <div className="space-y-2 pt-2">
            <p className="px-1 text-[12.5px] font-semibold text-(--muted)">{t('customerApp.chat.suggestTitle')}</p>
            <div className="flex flex-col items-start gap-2">
              {suggestions.map(({ key, vars }) => {
                const q = t(key, vars);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => void send(q)}
                    className="ca-press flex min-h-10 items-center gap-2 rounded-[14px] px-3.5 py-2 text-left text-[14px] font-semibold"
                    style={{ background: 'var(--card)', color: 'var(--accent)', boxShadow: 'var(--shadow)' }}
                  >
                    <Sparkles className="size-4 shrink-0" />
                    {q}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        {/* Pastki yozish maydoni ostida qolmasin — surishda shuncha joy qoldiriladi. */}
        <div ref={endRef} className="scroll-mb-32" />
      </div>
      {/* Yozish maydoni ekranga bog'lanadi — `Reveal` ichida qolib ketmasin. */}
      <ScreenPortal>
        <form
          className="fixed inset-x-0 bottom-0 z-20 px-3 pt-6 pb-[max(env(safe-area-inset-bottom),12px)]"
          // Xabar matni yozish maydoni ostidan ko'rinib turmasin.
          style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          {voice.error ? (
            <p role="alert" className="mx-auto mb-2 max-w-lg rounded-[14px] px-3.5 py-2 text-center text-[13px] leading-snug text-(--muted)" style={{ background: 'var(--card-2)' }}>
              {t(voice.error === 'micDenied' ? 'customerApp.chat.voice.denied' : 'customerApp.chat.voice.failed')}
            </p>
          ) : null}
          <div className="mx-auto flex max-w-lg items-end gap-2 rounded-[18px] bg-(--card) p-2" style={{ boxShadow: '0 16px 36px -14px rgba(11,60,100,.4), 0 0 0 1px var(--line)' }}>
            {recording || hearing ? (
              <VoiceRow
                levels={voice.levels}
                elapsed={formatVoiceElapsed(voice.elapsedMs)}
                label={t(recording ? 'customerApp.chat.voice.listening' : 'customerApp.chat.voice.working')}
                cancelLabel={t('customerApp.chat.voice.cancel')}
                doneLabel={t('customerApp.chat.voice.done')}
                hearing={hearing}
                onCancel={() => void voice.cancel()}
                onDone={() => void voice.stopAndTranscribe()}
              />
            ) : (
              <>
            <textarea
              value={text}
              onChange={(e) => {
                voice.clearError();
                setTyped(e.target.value.slice(0, 1000));
                if (failed) setWait({ failed: '' });
              }}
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
            {voice.supported && !text.trim() && !pending ? (
              <button
                type="button"
                onClick={() => {
                  haptic(webApp, 'tap');
                  void voice.start();
                }}
                aria-label={t('customerApp.chat.voice.start')}
                className="ca-press flex size-10 shrink-0 items-center justify-center rounded-[12px]"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Mic className="size-5" />
              </button>
            ) : (
            <button
              type="submit"
              disabled={!text.trim() || !!pending}
              aria-label={t('customerApp.chat.send')}
              className="ca-press flex size-10 shrink-0 items-center justify-center rounded-[12px] text-white disabled:opacity-40"
              style={{ background: 'var(--accent)' }}
            >
              <ArrowUp className="size-5" strokeWidth={2.6} />
            </button>
            )}
              </>
            )}
          </div>
        </form>
      </ScreenPortal>
    </div>
  );
}

/** Yozish maydoni o'rnida: bekor qilish, ovoz to'lqini va «Tayyor». */
function VoiceRow({
  levels,
  elapsed,
  label,
  cancelLabel,
  doneLabel,
  hearing,
  onCancel,
  onDone,
}: {
  levels: number[];
  elapsed: string;
  label: string;
  cancelLabel: string;
  doneLabel: string;
  hearing: boolean;
  onCancel: () => void;
  onDone: () => void;
}) {
  return (
    <>
      {hearing ? null : (
        <button
          type="button"
          onClick={onCancel}
          aria-label={cancelLabel}
          className="ca-press flex size-10 shrink-0 items-center justify-center rounded-[12px] text-(--muted)"
        >
          <X className="size-5" />
        </button>
      )}
      <div className={cn('flex h-10 min-w-0 flex-1 items-center gap-2.5', hearing && 'pl-2')} role="status">
        <span className="shrink-0 text-[14px] font-semibold">{label}</span>
        {hearing ? null : (
          <>
            <span aria-hidden className="flex h-6 min-w-0 flex-1 items-center gap-[3px] overflow-hidden">
              {levels.map((v, i) => (
                <span key={i} className="w-[3px] shrink-0 rounded-full" style={{ height: `${Math.round(v * 100)}%`, background: 'var(--accent)' }} />
              ))}
            </span>
            <span className="shrink-0 text-[13px] tabular-nums text-(--muted)">{elapsed}</span>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={onDone}
        disabled={hearing}
        aria-label={doneLabel}
        className="ca-press flex size-10 shrink-0 items-center justify-center rounded-[12px] text-white disabled:opacity-60"
        style={{ background: 'var(--accent)' }}
      >
        {hearing ? <Loader2 className="size-5 animate-spin" /> : <Check className="size-5" strokeWidth={2.6} />}
      </button>
    </>
  );
}

/**
 * Xabar kartasi. Vaqt matnning OXIRGI qatorida (messenjerlardagidek): ilgari
 * alohida qatorda turardi va bir so'zli xabar ham katta, bo'sh karta edi
 * (owner 2026-12-08). Sig'masa `float` uni o'zi keyingi qatorga tushiradi.
 */
function Bubble({
  from,
  text,
  time,
  joined: sameGroup = false,
  estimateLabel,
  footer,
}: {
  from: CustomerAppAiMessage['from'];
  text: string;
  time?: string;
  /** Oldingi xabar ham shu odamniki — kartalar bir-biriga yaqin, burchagi tekis. */
  joined?: boolean;
  estimateLabel: string;
  footer?: React.ReactNode;
}) {
  const me = from === 'me';
  const stamp = time ? (
    <span className={cn('float-right ml-2.5 mt-[5px] text-[11px] leading-4 tabular-nums', me ? 'text-white/75' : 'text-(--muted)')}>
      {time}
    </span>
  ) : null;
  return (
    <div className={me ? 'flex justify-end' : 'flex justify-start'}>
      <div
        className={cn(
          'min-w-0 break-words rounded-[18px] px-3.5 py-2 text-[15px] leading-[1.45]',
          me ? 'max-w-[80%] rounded-br-[6px]' : 'max-w-[86%] rounded-bl-[6px]',
          sameGroup && (me ? 'rounded-tr-[6px]' : 'rounded-tl-[6px]'),
        )}
        style={me ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--card)', boxShadow: 'var(--shadow)' }}
      >
        {me ? (
          <p className="flow-root whitespace-pre-wrap">
            {text}
            {stamp}
          </p>
        ) : (
          <AiText text={text} estimateLabel={estimateLabel} stamp={stamp} />
        )}
        {footer ? <div className="pb-1.5">{footer}</div> : null}
      </div>
    </div>
  );
}

/**
 * AI javobi: xatboshi, «•» ro'yxat va — server qo'shgan — taxminiy hisob
 * alohida blokda (summa yirik). Ilgari hammasi bitta oddiy matn edi va hisob
 * javob gapiga yopishib, o'qilmasdi. Matn serverda o'zgarmaydi (operator
 * «Murojaatlar» da xuddi shuni ko'radi) — bu faqat ko'rinish.
 */
function AiText({ text, estimateLabel, stamp }: { text: string; estimateLabel: string; stamp: React.ReactNode }) {
  const blocks = parseAiText(keepSums(text));
  const last = blocks.length - 1;
  return (
    <div className="space-y-2">
      {blocks.map((b, i) =>
        b.kind === 'estimate' ? (
          <div key={i} className="rounded-[12px] px-3 py-2.5" style={{ background: 'var(--accent-soft)' }}>
            <p className="text-[12px] font-semibold text-(--muted)">
              {estimateLabel}: {b.service}
            </p>
            <p className="mt-0.5 text-[19px] font-extrabold tracking-tight" style={{ color: 'var(--accent)' }}>
              ≈ {b.total}
            </p>
            {b.rest.map((line, k) => (
              <p key={k} className={k === 0 ? 'mt-1 text-[13px] tabular-nums' : 'mt-1 text-[12.5px] text-(--muted)'}>
                {line}
              </p>
            ))}
          </div>
        ) : b.kind === 'list' ? (
          <ul key={i} className="space-y-1">
            {b.items.map((item, k) => (
              <li key={k} className="flex gap-2">
                <span className="mt-[9px] size-1.5 shrink-0 rounded-full" style={{ background: 'var(--accent)' }} aria-hidden />
                <span className="flow-root min-w-0 flex-1">
                  {item}
                  {i === last && k === b.items.length - 1 ? stamp : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={i} className="flow-root whitespace-pre-wrap">
            {b.text}
            {i === last ? stamp : null}
          </p>
        ),
      )}
      {/* Hisob bloki ichida vaqt turmaydi — u blokdan keyin, o'z qatorida. */}
      {stamp && (last < 0 || blocks[last].kind === 'estimate') ? <div className="-mt-2 flow-root">{stamp}</div> : null}
    </div>
  );
}

/** Faqat nuqtalar: «Javob yozilmoqda» matni sarlavhada — ikki joyda takrorlanmasin. */
function Typing({ label }: { label: string }) {
  return (
    <div className="flex justify-start" role="status">
      <span className="sr-only">{label}</span>
      <div
        className="flex h-[38px] items-center gap-1 rounded-[18px] bg-(--card) px-4 shadow-(--shadow)"
        style={{ borderBottomLeftRadius: 6 }}
        aria-hidden
      >
        {[0, 150, 300].map((d) => (
          <span key={d} className="size-1.5 animate-bounce rounded-full bg-(--muted) motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />
        ))}
      </div>
    </div>
  );
}

/** Bir odamning ketma-ket xabarlari (5 daqiqa ichida) — bitta guruh. */
const joined = (prev: CustomerAppAiMessage | undefined, m: CustomerAppAiMessage) =>
  !!prev &&
  prev.from === m.from &&
  dayKey(prev.at) === dayKey(m.at) &&
  new Date(m.at).getTime() - new Date(prev.at).getTime() < 5 * 60_000;

/** Toshkent kuni — «2026-12-08». */
const dayKey = (iso: string) => new Date(new Date(iso).getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

/** Kun ajratgichi: «Bugun», «Kecha» yoki sana (messenjerlardagidek). */
function dayTitle(iso: string, locale: Parameters<typeof dayLabel>[1], t: (k: string) => string): string {
  const today = dayKey(new Date().toISOString());
  const key = dayKey(iso);
  if (key === today) return t('customerApp.chat.today');
  if (key === dayKey(new Date(Date.now() - 86_400_000).toISOString())) return t('customerApp.chat.yesterday');
  return dayLabel(iso, locale);
}
