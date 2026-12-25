import type { ReactNode } from 'react';
import { MessageSquare, Mic, MicOff, Sparkles, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { AssistantChatMessage } from '@/stores/assistant-ui-store';
import { useAssistantTalkStore } from '@/stores/assistant-talk-store';
import { TalkClock } from './AssistantTalkBar';
import { AssistantTalkLog } from './AssistantTalkLog';
import { SoundBlocked } from './TalkSoundBlocked';
import { TalkSphere } from './TalkSphere';
import { useTalkLabel } from './use-talk-label';

type Props = {
  /** Shu suhbatda yozuvga tushgan savol va javoblar. */
  messages: AssistantChatMessage[];
  onAsk: (text: string) => void;
  onNavigate?: () => void;
  /** Yopish: suhbat uzilmaydi, suzuvchi panelga o'tadi. Sahifada yo'q. */
  onClose?: () => void;
};

/**
 * Ovozli suhbat ekrani (egasi tanlagan «Yashil shar, yorug'», 2026-12-24).
 * Birinchi gapgacha shar katta; keyin u tepaga chiqadi va ostida yozishma
 * boradi (egasi, 2026-12-25): ilgari odamning gapi ham, Cleanet'niki ham bitta
 * joyda bir xil ko'rinardi va eski javob yangi savolga javobdek turardi.
 */
export function AssistantTalkStage({ messages, onAsk, onNavigate, onClose }: Props) {
  const { t } = useTranslation();
  const label = useTalkLabel();
  const phase = useAssistantTalkStore((s) => s.phase);
  const line = useAssistantTalkStore((s) => s.line);
  const muted = useAssistantTalkStore((s) => s.muted);
  const toggleMute = useAssistantTalkStore((s) => s.toggleMute);
  const stop = useAssistantTalkStore((s) => s.stop);
  const setView = useAssistantTalkStore((s) => s.setView);
  const steps = useAssistantTalkStore((s) => s.engine === 'steps');
  const interrupt = useAssistantTalkStore((s) => s.interrupt);
  const connecting = useAssistantTalkStore((s) => s.status === 'connecting');
  const started = messages.length > 0 || !!line.user || !!line.reply;

  return (
    <div
      role="region"
      aria-label={t('assistant.talk.title')}
      className="talk-surface flex min-h-0 flex-1 flex-col text-foreground"
    >
      <div
        className={cn(
          'mx-auto flex w-full shrink-0 items-center gap-2 pr-2',
          started ? 'max-w-3xl gap-1 pl-1 pt-1' : 'h-13 pl-4',
        )}
      >
        {started ? (
          <TalkSphere size={96} />
        ) : (
          <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{t('assistant.talk.title')}</p>
          {started && <TalkState label={label} className="mt-1" />}
        </div>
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

      {started ? (
        <>
          <SoundBlocked className="mt-1 self-center" />
          <AssistantTalkLog messages={messages} onAsk={onAsk} onNavigate={onNavigate} />
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
          <TalkSphere size={280} />
          <SoundBlocked />
          <TalkState label={label} />
          {/* Birinchi gap hali aytilmagan: nima deyish mumkinligi — bitta namuna. */}
          {!connecting && (
            <p className="mt-3 max-w-xs text-balance text-[15px] leading-snug text-muted-foreground">
              {t(steps ? 'assistant.talk.stepsHint' : 'assistant.talk.example')}
            </p>
          )}
        </div>
      )}
      {steps && phase === 'speaking' && (
        <button
          type="button"
          onClick={interrupt}
          className="min-h-11 shrink-0 self-center rounded-full px-4 text-sm font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('assistant.talk.interrupt')}
        </button>
      )}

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

/** Holat so'z bilan: katta sharda ostida, kichigida yonida. */
function TalkState({ label, className }: { label: string; className?: string }) {
  return (
    <p
      role="status"
      className={cn(
        'w-fit rounded-full bg-foreground px-4 py-1 text-sm font-semibold text-background dark:bg-white/15 dark:text-foreground',
        className,
      )}
    >
      {label}
    </p>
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
