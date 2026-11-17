import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import {
  closeOpenMarkdown,
  revealStep,
} from '@/modules/ai-assistant/smooth-text';
import { hidePartialTable } from '@/modules/ai-assistant/answer-format';
import { AssistantMessageBody, type AssistantNavLink } from './AssistantMessageBody';

type Props = {
  /** Hozircha kelgan (yoki yakuniy) matn. */
  text: string;
  /** Shu joygacha allaqachon ko'rsatilgan — undan davom etadi. */
  from?: number;
  /** Matn hali kelyapti — oxirida kursor turadi. */
  live?: boolean;
  links?: AssistantNavLink[];
  onNavigate?: () => void;
  /** Ko'rsatilgan uzunlik — oqimdan yakuniy javobga o'tishda kerak. */
  shownRef?: MutableRefObject<number>;
  /** Har o'sishda (ro'yxatni pastga surish uchun). */
  onGrow?: () => void;
  /** Hammasi ko'rsatildi va boshqa matn kelmaydi. */
  onDone?: () => void;
  /** Vizual blok — matn uning joyiga yetganda chiziladi. */
  ui?: string;
  uiAt?: number;
  /** Oqimda blok yozilmoqda (hali tekshirilmagan) — joy egallovchi. */
  uiPending?: boolean;
  onAsk?: (text: string) => void;
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

/**
 * AI javobini yozilayotgandek ochib boradi (ChatGPT/Claude kabi). Matn
 * bo'laklari qanday kelishidan qat'i nazar ekranda tekis o'sadi; tugagach
 * oddiy `AssistantMessageBody` (havolalar bilan) qoladi.
 */
export function AssistantStreamingText({
  text,
  from = 0,
  live = false,
  links,
  onNavigate,
  shownRef,
  onGrow,
  onDone,
  ui,
  uiAt,
  uiPending,
  onAsk,
}: Props) {
  const [reduced] = useState(prefersReducedMotion);
  const [shown, setShown] = useState(() => Math.min(from, text.length));
  // Harakat o'chirilgan bo'lsa — darhol hammasi; matn qisqarsa (bo'laklar
  // bekor qilindi) — uzunligigacha.
  const effective = reduced ? text.length : Math.min(shown, text.length);
  const growRef = useRef(onGrow);
  const doneRef = useRef(onDone);
  useLayoutEffect(() => {
    growRef.current = onGrow;
    doneRef.current = onDone;
  });

  useEffect(() => {
    if (shownRef) shownRef.current = effective;
  }, [effective, shownRef]);

  useEffect(() => {
    if (effective >= text.length) return;
    const frame = requestAnimationFrame(() => {
      setShown(revealStep(effective, text));
      growRef.current?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [effective, text]);

  const finished = !live && effective >= text.length;
  useEffect(() => {
    if (finished) doneRef.current?.();
  }, [finished]);

  if (finished) {
    return (
      <AssistantMessageBody text={text} links={links} onNavigate={onNavigate} ui={ui} uiAt={uiAt} onAsk={onAsk} />
    );
  }
  const uiShown = ui && effective >= (uiAt ?? text.length);
  return (
    <div className="assistant-typing">
      <AssistantMessageBody
        text={closeOpenMarkdown(hidePartialTable(text.slice(0, effective)))}
        onNavigate={onNavigate}
        ui={uiShown ? ui : undefined}
        uiAt={uiAt}
      />
      {uiPending ? (
        <div className="mt-3 h-24 animate-pulse rounded-xl bg-muted/50" aria-hidden />
      ) : null}
    </div>
  );
}
