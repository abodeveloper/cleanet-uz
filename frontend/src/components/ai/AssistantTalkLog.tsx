import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import { leadNumber } from '@/modules/ai-assistant/talk/lead-number';
import { cn } from '@/lib/utils';
import type { AssistantChatMessage } from '@/stores/assistant-ui-store';
import { useAssistantTalkStore } from '@/stores/assistant-talk-store';
import { AssistantActionCard } from './AssistantActionCard';
import { answerText } from '@/modules/ai-assistant/card-text';
import { AssistantMessageBody } from './AssistantMessageBody';
import { RichUiSlot } from './rich-ui/RichUiSlot';

type Props = {
  messages: AssistantChatMessage[];
  onAsk: (text: string) => void;
  onNavigate?: () => void;
};

const PERSON =
  'assistant-fade ml-auto w-fit max-w-[85%] whitespace-pre-wrap text-pretty break-words rounded-2xl rounded-br-sm bg-[#bdebcb] px-4 py-2.5 text-[15px] leading-normal dark:bg-[#14573f]';
const CLEANET =
  'assistant-fade w-fit max-w-[min(100%,36rem)] break-words rounded-2xl rounded-tl-sm bg-card px-4 py-3 text-left text-card-foreground shadow-lg shadow-black/5 dark:shadow-none';

/**
 * Ovozli suhbat yozishmasi: odam — o'ngda yashil, Cleanet — chapda oq.
 *
 * Oxirgi SAVOL ko'rinib turadi, pastki chet emas: uzun javobda pastga ergashsak,
 * javob boshidagi raqam va tasdiqlash tugmasi tepada ko'rinmay qolardi.
 */
export function AssistantTalkLog({ messages, onAsk, onNavigate }: Props) {
  const line = useAssistantTalkStore((s) => s.line);
  const phase = useAssistantTalkStore((s) => s.phase);
  const list = useRef<HTMLDivElement>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  /** Odam o'zi surib o'qiyapti — keyingi gapgacha tegilmaydi. */
  const reading = useRef(false);

  const place = useCallback((smooth: boolean) => {
    const el = list.current;
    if (!el || reading.current) return;
    const asked = el.querySelectorAll<HTMLElement>('[data-person]');
    const last = asked[asked.length - 1];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Joy yetsa brauzer o'zi pastki chetda to'xtaydi.
    el.scrollTo({
      top: last ? last.offsetTop - 8 : el.scrollHeight,
      behavior: smooth && !still ? 'smooth' : 'auto',
    });
  }, []);

  const spoken = messages.filter((m) => m.role === 'user').length + (line.user ? 1 : 0);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    reading.current = false;
    place(mounted.current);
    mounted.current = true;
  }, [spoken, place]);

  // Javob keldi, grafik yuklandi yoki ekran burildi.
  useEffect(() => {
    if (!content || !list.current) return;
    const observer = new ResizeObserver(() => place(true));
    observer.observe(content);
    observer.observe(list.current);
    return () => observer.disconnect();
  }, [content, place]);

  const hold = () => {
    reading.current = true;
  };
  const last = messages.at(-1);
  const waiting =
    phase === 'thinking' &&
    !line.hearing &&
    !line.reply &&
    (!!line.user || last?.role === 'user');

  return (
    <div
      ref={list}
      onWheel={hold}
      onTouchMove={hold}
      onKeyDown={hold}
      className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <div ref={setContent} className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pb-4 pt-2">
        {messages.map((m) =>
          m.role === 'user' ? (
            <p key={m.id} data-person className={PERSON}>
              {m.text}
            </p>
          ) : (
            <TalkAnswerCard key={m.id} answer={m} onAsk={onAsk} onNavigate={onNavigate} />
          ),
        )}
        {line.hearing && (
          <div data-person className={PERSON}>
            <Dots />
          </div>
        )}
        {line.user && (
          <p data-person className={PERSON}>
            {line.user}
          </p>
        )}
        {line.reply && <p className={cn(CLEANET, 'text-[15px] leading-normal')}>{line.reply}</p>}
        {waiting && (
          <div className={CLEANET}>
            <Dots />
          </div>
        )}
      </div>
    </div>
  );
}

/** Gap ketyapti yoki javob tayyorlanyapti; holatning so'zi tepada. */
function Dots() {
  return (
    <span className="flex h-5 items-center gap-1" aria-hidden>
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 rounded-full bg-current opacity-60 motion-safe:animate-bounce"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

/** Javob: bitta asosiy raqam bo'lsa — katta, ostida qolgan matn, grafik, amal. */
function TalkAnswerCard({
  answer,
  onAsk,
  onNavigate,
}: {
  answer: AssistantChatMessage;
  onAsk: (text: string) => void;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const said = answerText(answer);
  const lead = answer.isError ? null : leadNumber(said);
  const text = lead ? lead.rest : said;
  if (answer.stopped && !text && !answer.ui)
    return <p className="text-sm text-muted-foreground">{t('assistant.stopped')}</p>;
  return (
    <div className={cn(
        CLEANET,
        // Karta va grafik eni matnga qarab sakramasin.
        (answer.ui || answer.actions?.length) && 'w-full',
      )}>
      {/* Tasdiq kutayotgan amal — hammasidan oldin: tugma pastda ko'rinmay qolmasin. */}
      {answer.actions?.map((a) => (
        <AssistantActionCard key={a.token} messageId={answer.id} action={a} />
      ))}
      {lead && (
        <div className={cn(answer.actions?.length && 'mt-3')}>
          <p className="text-[13px] text-muted-foreground">{lead.label}</p>
          <p className="text-[28px] font-bold leading-tight tracking-tight tabular-nums">
            {lead.value}
          </p>
        </div>
      )}
      {answer.ui && (
        <div className={cn((lead || answer.actions?.length) && 'mt-3')}>
          <RichUiSlot ui={answer.ui} onAsk={onAsk} onNavigate={onNavigate} />
        </div>
      )}
      {text && (
        <div className={cn((lead || answer.ui || answer.actions?.length) && 'mt-2.5')}>
          <AssistantMessageBody text={text} links={answer.links} onNavigate={onNavigate} />
        </div>
      )}
    </div>
  );
}
