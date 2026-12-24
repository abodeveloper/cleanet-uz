import type { ReactNode } from 'react';
import { MessageSquare, Mic, MicOff, Sparkles, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { leadNumber } from '@/modules/ai-assistant/talk/lead-number';
import { cn } from '@/lib/utils';
import type { AssistantChatMessage } from '@/stores/assistant-ui-store';
import { useAssistantTalkStore } from '@/stores/assistant-talk-store';
import { AssistantActionCard } from './AssistantActionCard';
import { AssistantMessageBody } from './AssistantMessageBody';
import { TalkClock } from './AssistantTalkBar';
import { RichUiSlot } from './rich-ui/RichUiSlot';
import { SoundBlocked } from './TalkSoundBlocked';
import { TalkSphere } from './TalkSphere';
import { useTalkLabel } from './use-talk-label';

type Props = {
  /** Oxirgi javob; hali yo'q yoki yangi savol ketgan bo'lsa — bo'sh. */
  answer: AssistantChatMessage | null;
  onAsk: (text: string) => void;
  onNavigate?: () => void;
  /** Yopish: suhbat uzilmaydi, suzuvchi panelga o'tadi. Sahifada yo'q. */
  onClose?: () => void;
};

/**
 * Ovozli suhbat ekrani (egasi tanlagan «Yashil shar, yorug'», 2026-12-24).
 * Yozma suhbat o'chmaydi — «Chat» uni ochadi.
 */
export function AssistantTalkStage({ answer, onAsk, onNavigate, onClose }: Props) {
  const { t } = useTranslation();
  const label = useTalkLabel();
  const phase = useAssistantTalkStore((s) => s.phase);
  const heard = useAssistantTalkStore((s) => s.heard);
  const spoken = useAssistantTalkStore((s) => s.spoken);
  const muted = useAssistantTalkStore((s) => s.muted);
  const toggleMute = useAssistantTalkStore((s) => s.toggleMute);
  const stop = useAssistantTalkStore((s) => s.stop);
  const setView = useAssistantTalkStore((s) => s.setView);
  const steps = useAssistantTalkStore((s) => s.engine === 'steps');
  const interrupt = useAssistantTalkStore((s) => s.interrupt);
  const connecting = useAssistantTalkStore((s) => s.status === 'connecting');
  const caption = phase === 'speaking' || !heard ? spoken : heard;

  return (
    <div
      role="region"
      aria-label={t('assistant.talk.title')}
      className="talk-surface flex min-h-0 flex-1 flex-col text-foreground"
    >
      <div className="flex h-13 shrink-0 items-center gap-2 pl-4 pr-2">
        <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {t('assistant.talk.title')}
        </p>
        <TalkClock />
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('assistant.close')}
            className="flex size-9 items-center justify-center rounded-md hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" />
          </button>
        ) : (
          <span className="w-2" />
        )}
      </div>

      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col items-center px-4">
        <div
          className={cn(
            'flex w-full flex-col items-center text-center',
            answer ? 'shrink-0' : 'min-h-0 flex-1 justify-center gap-2',
          )}
        >
          <TalkSphere size={answer ? 184 : 280} className={answer ? '-my-3' : undefined} />
          <SoundBlocked />
          <p
            role="status"
            className="rounded-full bg-foreground px-4 py-1.5 text-sm font-semibold text-background dark:bg-white/15 dark:text-foreground"
          >
            {label}
          </p>
          {caption && (
            <p
              className={cn(
                'max-w-md text-balance font-semibold',
                answer
                  ? 'mt-2.5 line-clamp-2 text-base leading-snug'
                  : 'mt-3 line-clamp-4 text-xl leading-snug',
              )}
            >
              {caption}
            </p>
          )}
          {/* Birinchi gap hali aytilmagan: nima deyish mumkinligi — bitta namuna. */}
          {!caption && !answer && !connecting && (
            <p className="mt-3 max-w-xs text-balance text-[15px] leading-snug text-muted-foreground">
              {t(steps ? 'assistant.talk.stepsHint' : 'assistant.talk.example')}
            </p>
          )}
          {steps && phase === 'speaking' && (
            <button
              type="button"
              onClick={interrupt}
              className="mt-2 min-h-11 rounded-full px-4 text-sm font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('assistant.talk.interrupt')}
            </button>
          )}
        </div>
        {answer && (
          <div className="mt-3 min-h-0 w-full flex-1 overflow-y-auto overscroll-contain pb-2">
            <TalkAnswerCard answer={answer} onAsk={onAsk} onNavigate={onNavigate} />
          </div>
        )}
      </div>

      <div className="flex shrink-0 justify-center gap-7 px-4 pb-5 pt-3">
        <RoundButton
          label={t('assistant.talk.mic')}
          hint={t(muted ? 'assistant.talk.micOn' : 'assistant.talk.micOff')}
          pressed={muted}
          onClick={toggleMute}
        >
          {muted ? <MicOff /> : <Mic />}
        </RoundButton>
        <RoundButton label={t('assistant.talk.stop')} danger onClick={() => stop()}>
          <X />
        </RoundButton>
        <RoundButton
          label={t('assistant.talk.chat')}
          hint={t('assistant.talk.openChat')}
          onClick={() => setView('chat')}
        >
          <MessageSquare />
        </RoundButton>
      </div>
    </div>
  );
}

function RoundButton({
  label,
  hint,
  pressed,
  danger = false,
  onClick,
  children,
}: {
  label: string;
  hint?: string;
  pressed?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={hint ?? label}
      aria-pressed={pressed}
      className="group/round flex w-17 flex-col items-center gap-1.5 text-xs focus-visible:outline-none"
    >
      <span
        className={cn(
          'flex size-15 items-center justify-center rounded-full transition-colors [&_svg]:size-6',
          'group-focus-visible/round:ring-2 group-focus-visible/round:ring-ring group-focus-visible/round:ring-offset-2',
          danger
            ? 'bg-red-600 text-white shadow-md group-hover/round:bg-red-700'
            : pressed
              ? 'bg-foreground text-background'
              : 'bg-card shadow-md group-hover/round:bg-muted dark:bg-white/15 dark:shadow-none dark:group-hover/round:bg-white/25',
        )}
      >
        {children}
      </span>
      {label}
    </button>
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
  const lead = answer.isError ? null : leadNumber(answer.text);
  const text = lead ? lead.rest : answer.text;
  return (
    <div className="assistant-fade rounded-2xl bg-card p-4 text-left text-card-foreground shadow-lg shadow-black/5 dark:shadow-none">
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
