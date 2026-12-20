import { MessageCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/i18n';
import { useAiEnabled } from '@/modules/companies';
import { useWorkshopBrief, workshopBriefText } from '@/modules/insights';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';

/**
 * «AI xulosasi» — oxirgi 30 kunning odati: qayerda va nega kutilyapti. Yuqoridagi
 * «E'tibor kerak» hozirgi holatni aytadi. AI o'chiq korxonada ham xulosa bor
 * (uni qoidalar topadi), faqat AI nomi va chat tugmasi yo'q.
 */
export function LineBriefCard({ lineId, lineName }: { lineId: string; lineName: string | null }) {
  const { t } = useTranslation();
  const aiEnabled = useAiEnabled();
  const openChat = useAssistantUiStore((s) => s.openChat);
  const { data, isError } = useWorkshopBrief(lineId);
  // Qo'shimcha blok: yuklanmasa sahifaning asosiy ishiga xalaqit bermaydi.
  if (isError && !data) return null;
  const named = lineId !== 'all' && lineId !== 'none' && lineName;

  return (
    <section className="flex flex-wrap items-start gap-x-4 gap-y-3 rounded-xl bg-card p-4 shadow-[var(--shadow-card)] sm:flex-nowrap sm:p-5">
      <div className="flex min-w-0 flex-1 basis-full items-start gap-3 sm:basis-auto sm:gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">{t(aiEnabled ? 'workshopBrief.title' : 'workshopBrief.titlePlain')}</h2>
          {data ? (
            <p className="mt-1 max-w-[74ch] text-sm text-muted-foreground">{data.text ?? workshopBriefText(data.analysis, t)}</p>
          ) : (
            <div className="mt-2 max-w-[74ch] space-y-2" aria-hidden>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          )}
        </div>
      </div>
      {aiEnabled && data && data.analysis.status !== 'thin' ? (
        <Button
          variant="outline"
          className="max-sm:w-full"
          onClick={() =>
            openChat(named ? t('workshopBrief.askPrompt', { line: lineName }) : t('workshopBrief.askPromptAll'))
          }
        >
          <MessageCircle aria-hidden />
          {t('workshopBrief.ask')}
        </Button>
      ) : null}
    </section>
  );
}
