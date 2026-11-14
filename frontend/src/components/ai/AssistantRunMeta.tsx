import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useTranslation } from '@/i18n';
import type { AssistantStageKey } from '@/modules/ai-assistant/ask-stages';
import { cn } from '@/lib/utils';

/**
 * Javob ustidagi «8 soniyada tayyorlandi · 3 ta qadam» (ChatGPT'dagi
 * «Thought for 8s» naqshi). Bosilsa o'tilgan bosqichlar ochiladi — AI qaysi
 * ma'lumotga qaraganini xodim ko'radi. Bosqichlar faqat oqim bilan kelgan
 * javobda bo'ladi (keshdan kelganda — yo'q).
 */
export function AssistantRunMeta({
  meta,
}: {
  meta: { stages: AssistantStageKey[]; ms: number };
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const seconds = Math.max(1, Math.round(meta.ms / 1000));
  const steps = meta.stages.length;

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => steps > 0 && setOpen((v) => !v)}
        aria-expanded={steps > 0 ? open : undefined}
        className={cn(
          '-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[12px] text-muted-foreground',
          steps > 0 && 'transition-colors hover:bg-muted hover:text-foreground',
        )}
      >
        {t('assistant.run.readyIn', { n: seconds })}
        {steps > 0 && (
          <>
            <span aria-hidden>·</span>
            {t('assistant.run.steps', { count: steps })}
            <ChevronDown
              className={cn('size-3.5 transition-transform', open && 'rotate-180')}
            />
          </>
        )}
      </button>
      {open && (
        <ol className="mt-1 space-y-1 border-l border-border pl-3">
          {meta.stages.map((key, i) => (
            <li
              key={`${key}-${i}`}
              className="flex items-center gap-2 text-[12px] text-muted-foreground"
            >
              <Check className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {t(`assistant.stages.${key}` as 'assistant.stages.writing')}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
