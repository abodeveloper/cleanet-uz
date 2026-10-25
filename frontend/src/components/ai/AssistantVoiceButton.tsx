import { Loader2, Mic, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  formatVoiceElapsed,
  type AssistantVoicePhase,
} from '@/modules/ai-assistant/use-assistant-voice';

type Props = {
  phase: AssistantVoicePhase;
  elapsedMs: number;
  disabled?: boolean;
  labelStart: string;
  labelStop: string;
  labelBusy: string;
  onToggle: () => void;
  onCancel?: () => void;
};

/** Composer yonidagi mikrofon — yozish / to‘xtatish / STT kutish. */
export function AssistantVoiceButton({
  phase,
  elapsedMs,
  disabled,
  labelStart,
  labelStop,
  labelBusy,
  onToggle,
  onCancel,
}: Props) {
  if (phase === 'unsupported') return null;

  const recording = phase === 'recording';
  const busy = phase === 'transcribing';

  return (
    <div className="flex shrink-0 items-center gap-1">
      {recording && (
        <span
          className="hidden tabular-nums text-[11px] font-medium text-destructive sm:inline"
          aria-live="polite"
        >
          {formatVoiceElapsed(elapsedMs)}
        </span>
      )}
      <Button
        type="button"
        variant={recording ? 'destructive' : 'outline'}
        size="icon"
        className={cn(
          'size-11 shrink-0 rounded-xl sm:size-10',
          recording && 'animate-pulse',
        )}
        disabled={disabled || busy}
        aria-label={busy ? labelBusy : recording ? labelStop : labelStart}
        title={busy ? labelBusy : recording ? labelStop : labelStart}
        onClick={() => {
          if (busy) return;
          onToggle();
        }}
        onContextMenu={(e) => {
          if (recording && onCancel) {
            e.preventDefault();
            onCancel();
          }
        }}
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : recording ? (
          <Square className="size-3.5 fill-current" />
        ) : (
          <Mic className="size-4" />
        )}
      </Button>
    </div>
  );
}
