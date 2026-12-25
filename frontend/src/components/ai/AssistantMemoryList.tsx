import { useState } from 'react';
import { Brain, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import {
  MEMORY_CHARS,
  MEMORY_MAX,
  memoryApi,
  useAssistantMemories,
  type AssistantMemory,
} from '@/modules/ai-assistant/memory-api';
import { statusOf } from '@/modules/ai-assistant/threads-api';
import { AssistantListLoading, AssistantListRow } from './AssistantListRow';

/**
 * «Xotira» — xodim «eslab qol» degan gaplar: ko'rish, qo'shish, o'chirish.
 * AI o'zi hech narsa qo'shmaydi, shuning uchun bu yerda faqat xodimning so'zi.
 */
export function AssistantMemoryList({ inSidebar }: { inSidebar: boolean }) {
  const { t } = useTranslation();
  const { memories, loading, failed, refresh } = useAssistantMemories();
  const [draft, setDraft] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AssistantMemory | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const text = draft?.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      await memoryApi.add(text);
      setDraft(null);
      toast.success(t('assistant.memory.added'));
    } catch (err) {
      appToast.error(getErrorMessage(err) ?? t('assistant.memory.addFailed'));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const remove = async (m: AssistantMemory) => {
    setBusy(true);
    try {
      await memoryApi.remove(m.id);
      toast.success(t('assistant.memory.removed'));
    } catch (err) {
      // Boshqa oynada yoki suhbatda o'chirilgan — natija baribir shu.
      if (statusOf(err) !== 404) appToast.error(t('assistant.alerts.removeFailed'));
    } finally {
      setBusy(false);
      setRemoving(null);
      refresh();
    }
  };

  if (loading) return <AssistantListLoading rows={3} />;
  if (failed) {
    return (
      <EmptyState
        bare
        scene={false}
        icon={Brain}
        title={t('assistant.memory.failed')}
        description={t('assistant.historyFailedText')}
        action={
          <Button variant="outline" onClick={refresh}>
            {t('assistant.retry')}
          </Button>
        }
      />
    );
  }

  const list = memories ?? [];
  const full = list.length >= MEMORY_MAX;
  const addButton = (
    <Button variant="outline" className="w-full" disabled={full} onClick={() => setDraft('')}>
      <Plus className="size-4" />
      {t('assistant.memory.add')}
    </Button>
  );

  return (
    <div className="space-y-4">
      {list.length === 0 ? (
        <EmptyState
          bare
          scene={false}
          icon={Brain}
          title={t('assistant.memory.empty')}
          description={t('assistant.memory.emptyHint')}
          action={addButton}
        />
      ) : (
        <>
          {addButton}
          <ul className="space-y-0.5">
            {list.map((m) => (
              <AssistantListRow
                key={m.id}
                inSidebar={inSidebar}
                menuLabel={t('assistant.rowMenu', { title: m.text })}
                actions={[
                  {
                    label: t('assistant.alerts.remove'),
                    icon: Trash2,
                    onSelect: () => setRemoving(m),
                    danger: true,
                  },
                ]}
              >
                <span className="min-w-0 flex-1 break-words text-sm leading-snug text-foreground">
                  {m.text}
                </span>
              </AssistantListRow>
            ))}
          </ul>
          <p className="px-2.5 text-[13px] leading-snug text-muted-foreground">
            {full ? t('assistant.memory.full', { max: MEMORY_MAX }) : t('assistant.memory.hint')}
          </p>
        </>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && !busy && setDraft(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('assistant.memory.addTitle')}</DialogTitle>
            <DialogDescription>{t('assistant.memory.hint')}</DialogDescription>
          </DialogHeader>
          <form
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <DialogBody className="grid gap-1.5">
              <Label htmlFor="memory-text">{t('assistant.memory.textLabel')}</Label>
              <Textarea
                id="memory-text"
                autoFocus
                rows={3}
                maxLength={MEMORY_CHARS}
                value={draft ?? ''}
                placeholder={t('assistant.memory.textPlaceholder')}
                onChange={(e) => setDraft(e.target.value)}
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                {t('common.actions.cancel')}
              </Button>
              <Button type="submit" disabled={busy || (draft?.trim().length ?? 0) < 2}>
                {t('common.actions.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && !busy && setRemoving(null)}
        title={t('assistant.alerts.removeTitle')}
        description={t('assistant.memory.removeBody', { title: removing?.text ?? '' })}
        confirmLabel={t('assistant.alerts.remove')}
        confirmVariant="destructive"
        isLoading={busy}
        onConfirm={() => removing && void remove(removing)}
      />
    </div>
  );
}
