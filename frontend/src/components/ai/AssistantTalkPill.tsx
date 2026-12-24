import { Mic, MicOff, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useAssistantTalkStore } from '@/stores/assistant-talk-store';
import { SoundBlocked } from './TalkSoundBlocked';
import { TalkSphere } from './TalkSphere';
import { useTalkLabel } from './use-talk-label';

const round =
  'flex size-11 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/**
 * Chat yopiq, suhbat davom etyapti: istalgan sahifa ustida kichik panel.
 * Bosilsa chat ochiladi; javob, grafik va tasdiq kartasi o'sha yerda.
 */
export function AssistantTalkPill({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const label = useTalkLabel();
  const spoken = useAssistantTalkStore((s) => s.spoken);
  const attachment = useAssistantTalkStore((s) => s.attachment);
  const muted = useAssistantTalkStore((s) => s.muted);
  const toggleMute = useAssistantTalkStore((s) => s.toggleMute);
  const stop = useAssistantTalkStore((s) => s.stop);
  return (
    <div
      role="region"
      aria-label={t('assistant.talk.title')}
      className={cn(
        'fixed inset-x-3 bottom-[calc(var(--tabbar-height)+0.75rem)] z-40 rounded-2xl p-3.5 shadow-xl',
        'bg-[#002a30] text-white dark:border dark:border-border dark:bg-elevated',
        'sm:left-auto sm:w-96 lg:bottom-6 lg:right-6',
      )}
    >
      <SoundBlocked className="w-full justify-center" />
      {(spoken || attachment) && (
        <div className="mb-2.5 text-sm leading-snug">
          {spoken && <p className="line-clamp-3">{spoken}</p>}
          {attachment && (
            <button
              type="button"
              onClick={onOpen}
              className="mt-1 py-1 font-medium underline underline-offset-4"
            >
              {t(
                attachment === 'card'
                  ? 'assistant.talk.openCard'
                  : 'assistant.talk.openVisual',
              )}
            </button>
          )}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('assistant.talk.openChat')}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <TalkSphere size={56} className="-m-1" />
          <span role="status" className="min-w-0 truncate text-[15px] font-semibold">
            {label}
          </span>
        </button>
        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={t(muted ? 'assistant.talk.micOn' : 'assistant.talk.micOff')}
          className={cn(round, 'bg-white/15 hover:bg-white/25')}
        >
          {muted ? <MicOff className="size-5" /> : <Mic className="size-5" />}
        </button>
        <button
          type="button"
          onClick={() => stop()}
          aria-label={t('assistant.talk.stop')}
          className={cn(round, 'bg-red-600 hover:bg-red-700')}
        >
          <X className="size-5" />
        </button>
      </div>
    </div>
  );
}
