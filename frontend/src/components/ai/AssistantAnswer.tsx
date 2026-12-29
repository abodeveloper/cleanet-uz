import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  closeOpenMarkdown,
  continueFrom,
  liveRichUi,
  revealLimit,
  settledAt,
  revealStep,
  richUiBreak,
  visibleAnswer,
} from '@/modules/ai-assistant/smooth-text';
import {
  hidePartialMarkup,
  hidePartialTable,
} from '@/modules/ai-assistant/answer-format';
import type { AssistantStageKey } from '@/modules/ai-assistant/ask-stages';
import type { AssistantChatMessage } from '@/stores/assistant-ui-store';
import { cn } from '@/lib/utils';
import { AssistantActionCard } from './AssistantActionCard';
import { answerText } from '@/modules/ai-assistant/card-text';
import { AssistantChartView } from './AssistantChartView';
import { AssistantMessageBody } from './AssistantMessageBody';
import { AssistantMessageFooter } from './AssistantMessageFooter';
import { AssistantRunLine } from './AssistantRunLine';
import { RichUiSlot } from './rich-ui/RichUiSlot';

/** Hali tayyorlanayotgan javob — oqimdan kelgani. */
export type LiveAnswer = {
  /** Kelgan matn, model yozganidek (blok va belgilar bilan). */
  raw: string;
  /** Tekshirilgan blok; `null` — tekshiruvdan o'tmadi, `undefined` — hali yo'q. */
  ui?: string | null;
  stages: AssistantStageKey[];
  startedAt: number;
};

type Props = {
  message: AssistantChatMessage;
  live?: LiveAnswer;
  isLast: boolean;
  busy: boolean;
  onNavigate?: () => void;
  onAsk: (text: string) => void;
  onRegenerate?: (answer: AssistantChatMessage) => void;
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

/**
 * AI javobi — savol yuborilganidan tarixda qolguncha BITTA komponent.
 *
 * Tartib yuqoridan pastga: holat qatori → matn → vizual blok → qolgan matn →
 * grafik, amal, havola va tugmalar. Yuqoridagisi joyiga tushmaguncha pastdagisi
 * chiqmaydi, chiqqani esa qayta qurilmaydi. Ilgari oqim, ochilish va tarix uch
 * xil komponent edi: almashganda matn siljir, grafik esa tugagan matnning
 * o'rtasiga kirib qolardi (egasi, 2026-12-23).
 */
export const AssistantAnswer = memo(function AssistantAnswer({
  message,
  live,
  isLast,
  busy,
  onNavigate,
  onAsk,
  onRegenerate,
}: Props) {
  const [reduced] = useState(prefersReducedMotion);
  /** Shu yerda tug'ilgan javob — ochilib boradi; tarixdagisi darhol to'liq. */
  const [fresh] = useState(() => !!live);

  const text = live ? visibleAnswer(live.raw) : answerText(message);
  const liveBlock = live && live.ui !== null ? liveRichUi(live.raw) : null;
  const ui = live ? (live.ui ?? undefined) : message.ui;
  const blockAt = live
    ? liveBlock?.at
    : ui
      ? richUiBreak(text, message.uiAt)
      : undefined;
  const hasBlock = blockAt !== undefined;

  const [blockReady, setBlockReady] = useState(false);
  const onBlockReady = useCallback(() => setBlockReady(true), []);

  const [shown, setShown] = useState(text.length);
  const [prevText, setPrevText] = useState(text);
  if (prevText !== text) {
    setPrevText(text);
    if (!text.startsWith(prevText.slice(0, shown))) {
      setShown(
        live
          ? // Model qaytadan yozyapti (`reset`) — umumiy boshidan.
            continueFrom(text, prevText, shown)
          : // Yakuniy matn: server uni biroz tuzatadi — o'rnida qoladi.
            Math.max(
              settledAt(text.length, prevText.length, shown),
              blockReady ? (blockAt ?? 0) : 0,
            ),
      );
    }
  }
  // Qaytadan yozilayotgan javobning bloki ham yangidan kutiladi.
  if (blockReady && !hasBlock) setBlockReady(false);

  const waitBlock = fresh && hasBlock && !blockReady;
  const limit = revealLimit(shown, text.length, waitBlock ? blockAt : null);
  const effective = reduced && fresh ? limit : Math.min(shown, limit);

  useEffect(() => {
    if (effective >= limit) return;
    const frame = requestAnimationFrame(() =>
      setShown(revealStep(effective, text.slice(0, limit))),
    );
    return () => cancelAnimationFrame(frame);
  }, [effective, limit, text]);

  const done = !live && !waitBlock && effective >= text.length;
  const blockVisible = hasBlock && effective >= blockAt;
  const pendingSource = liveBlock?.source;
  const isLive = !!live;

  const block = useMemo(
    () =>
      blockVisible ? (
        <RichUiSlot
          ui={ui}
          pendingSource={pendingSource}
          live={isLive}
          fresh={fresh}
          onAsk={onAsk}
          onNavigate={onNavigate}
          onReady={fresh ? onBlockReady : undefined}
        />
      ) : null,
    [blockVisible, ui, pendingSource, isLive, fresh, onAsk, onNavigate, onBlockReady],
  );

  const tailClassName = fresh ? 'assistant-reveal' : undefined;
  const extras =
    done && (message.charts?.length || message.actions?.length) ? (
      <>
        {message.charts?.map((c, i) => <AssistantChartView key={i} chart={c} />)}
        {message.actions?.map((a) => (
          <AssistantActionCard key={a.token} messageId={message.id} action={a} />
        ))}
      </>
    ) : null;

  return (
    <>
      <AssistantRunLine
        live={live}
        writing={effective > 0}
        meta={message.meta}
        stopped={message.stopped}
      />
      <div className={cn(!done && 'assistant-typing')}>
        <AssistantMessageBody
          text={
            done
              ? text
              : closeOpenMarkdown(
                  hidePartialMarkup(hidePartialTable(text.slice(0, effective))),
                )
          }
          block={block}
          blockAt={blockAt}
          links={done ? message.links : undefined}
          onNavigate={onNavigate}
          tailClassName={tailClassName}
        >
          {extras}
        </AssistantMessageBody>
      </div>
      {done && !message.result && (
        <div className={tailClassName}>
          <AssistantMessageFooter
            message={message}
            isLast={isLast}
            busy={busy}
            onAsk={onAsk}
            onRegenerate={onRegenerate && (() => onRegenerate(message))}
          />
        </div>
      )}
    </>
  );
});
