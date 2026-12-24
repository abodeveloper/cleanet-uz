import { ArrowUpRight, AudioLines } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { TalkSphere } from './TalkSphere';

/** Bo'sh chat (suhbat yoqilgan korxonada): shar va uchta misol. */
export function AssistantTalkStart({
  prompts,
  onPick,
}: {
  prompts: string[];
  onPick: (prompt: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center text-center">
      <TalkSphere idle size={176} className="-my-3" />
      <p className="mt-2 text-xl font-bold leading-snug text-foreground">
        {t('assistant.talk.startTitle')}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        {t('assistant.talk.startText')}
      </p>
      <div className="mt-4 flex w-full flex-col gap-2">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onPick(prompt)}
            className="flex items-center gap-3 rounded-xl bg-card px-3.5 py-3 text-left text-sm leading-snug shadow-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="min-w-0 flex-1">{prompt}</span>
            <ArrowUpRight className="size-4 shrink-0 text-primary" />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Boshlash tugmasi yozish maydoni USTIDA, aylanadigan qismda emas: kichik
 * telefonda misollar ostida qolib, yarmi kesilib ko'rinardi.
 */
export function TalkStartButton({
  onStart,
  disabled,
}: {
  onStart: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="px-4 pb-2 pt-2.5">
      <Button
        type="button"
        disabled={disabled}
        onClick={onStart}
        className="h-13 w-full rounded-xl text-base font-bold [&_svg]:size-5"
      >
        <AudioLines />
        {t('assistant.talk.startButton')}
      </Button>
    </div>
  );
}
