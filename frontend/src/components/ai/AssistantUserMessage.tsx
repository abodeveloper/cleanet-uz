import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Pencil } from 'lucide-react';
import { HintTooltip } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

type Props = {
  text: string;
  /** Javob tayyorlanmoqda — tahrir yopiq. */
  busy: boolean;
  /** Tahrirlangan savol yuboriladi; undan keyingi suhbat o'chadi (ChatGPT kabi). */
  onEdit: (text: string) => void;
};

/**
 * Xodim savoli — o'ngda kulrang pufak; ostida (ustiga kelganda) nusxa olish
 * va «Savolni tahrirlash». Tahrirda pufak matn maydoniga aylanadi.
 */
export function AssistantUserMessage({ text, busy, onEdit }: Props) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) return;
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [editing]);

  const submit = () => {
    const next = draft.trim();
    if (!next) return;
    setEditing(false);
    if (next !== text.trim()) onEdit(next);
  };

  if (editing) {
    return (
      <div className="w-full rounded-2xl border border-border bg-muted/60 p-2">
        <textarea
          ref={ref}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.min(e.target.scrollHeight, 240)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
            if (e.key === 'Escape') {
              setDraft(text);
              setEditing(false);
            }
          }}
          rows={1}
          className="w-full resize-none bg-transparent px-1.5 py-1 text-[14px] leading-[1.6] text-foreground outline-none"
        />
        <div className="mt-1 flex justify-end gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(text);
              setEditing(false);
            }}
          >
            {t('assistant.editCancel')}
          </Button>
          <Button type="button" size="sm" onClick={submit} disabled={!draft.trim() || busy}>
            {t('assistant.send')}
          </Button>
        </div>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ruxsat yo'q — jim */
    }
  };

  const iconButton =
    'flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';

  return (
    <div className="group/user flex max-w-[85%] flex-col items-end">
      <div className="whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-muted px-3.5 py-2 text-[14px] leading-[1.6] text-foreground">
        {text}
      </div>
      <div
        className={cn(
          'mt-0.5 flex items-center gap-0.5 transition-opacity',
          '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/user:opacity-100 [@media(hover:hover)]:focus-within:opacity-100',
        )}
      >
        <HintTooltip label={t(copied ? 'assistant.feedback.copied' : 'assistant.feedback.copy')}>
          <button
            type="button"
            aria-label={t('assistant.feedback.copy')}
            onClick={() => void copy()}
            className={iconButton}
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </button>
        </HintTooltip>
        {!busy && (
          <HintTooltip label={t('assistant.editQuestion')}>
            <button
              type="button"
              aria-label={t('assistant.editQuestion')}
              onClick={() => {
                setDraft(text);
                setEditing(true);
              }}
              className={iconButton}
            >
              <Pencil className="size-3.5" />
            </button>
          </HintTooltip>
        )}
      </div>
    </div>
  );
}
