import { Volume2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useAssistantTalkStore } from '@/stores/assistant-talk-store';

/** Brauzer ovozni to'sgan (iPhone, qulflangan varaq) — odam sababini bilsin. */
export function SoundBlocked({ className }: { className?: string }) {
  const { t } = useTranslation();
  const blocked = useAssistantTalkStore((s) => s.soundBlocked);
  const unblock = useAssistantTalkStore((s) => s.unblockSound);
  if (!blocked) return null;
  return (
    <button
      type="button"
      onClick={unblock}
      className={cn(
        'mb-2 flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}
    >
      <Volume2 className="size-4" aria-hidden />
      {t('assistant.talk.enableSound')}
    </button>
  );
}
