import type { FormEvent, KeyboardEvent, ReactNode, RefObject } from "react";
import { ArrowUp, AudioLines, Loader2, Mic, Square, X } from "lucide-react";
import { useTranslation } from "@/i18n";
import {
  formatVoiceElapsed,
  type AssistantVoicePhase,
} from "@/modules/ai-assistant/use-assistant-voice";
import { cn } from "@/lib/utils";

type Props = {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  asking: boolean;
  /** Javob tayyorlanayotganda — «To'xtatish» (ChatGPT/Claude kabi). */
  onStop?: () => void;
  phase: AssistantVoicePhase;
  elapsedMs: number;
  levels: number[];
  supported: boolean;
  onToggleVoice: () => void;
  onCancelVoice: () => void;
  /** Jonli ovozli suhbat; berilmasa tugma yo'q (korxonada yoqilmagan). */
  onTalk?: () => void;
  minHeight: number;
  maxHeight: number;
  /**
   * Sahifada — ustidagi chiziqsiz (maydon o'zi suzib turadi, ChatGPT kabi);
   * chiziq tor ustunda oxirgi xabarni kesib o'tgandek ko'rinardi.
   */
  embedded?: boolean;
  /** Savol berib bo'lmaydi (chegara tugagan) — sababi ustida yozilgan. */
  blocked?: boolean;
  /** Matnli buyruq yoziladi, ovoz (pullik) esa yo'q — kunlik savol tugaganda. */
  voiceBlocked?: boolean;
  /** Maydon ICHIDA, tugma yonida — masalan «3 ta qoldi» (alohida qator emas). */
  badge?: ReactNode;
  /**
   * Maydon kartasining TEPA qismi (Claude/ChatGPT naqshi): chegara xabari
   * alohida suzuvchi blok emas, maydon bilan bitta yaxlit karta.
   */
  notice?: ReactNode;
  /** To'silganda maydondagi yozuv. */
  blockedPlaceholder?: string;
};

function VoiceWaveform({ levels }: { levels: number[] }) {
  return (
    <div
      className="flex h-10 w-full items-center justify-center gap-[2px]"
      aria-hidden
    >
      {levels.map((level, i) => {
        // Markaz balandroq — chetlari yumshoqroq (silliqlik).
        const mid = (levels.length - 1) / 2;
        const envelope = 1 - Math.abs(i - mid) / (mid + 0.01);
        const h = Math.max(4, Math.round(level * envelope * 36));
        return (
          <span
            key={i}
            className="w-[3px] shrink-0 rounded-full bg-primary transition-[height] duration-75 ease-out"
            style={{ height: `${h}px` }}
          />
        );
      })}
    </div>
  );
}

/**
 * Zamonaviy dictation composer:
 * bo‘sh → o‘ngda mic; matn bor → Send; yozish → to‘liq enli waveform.
 */
export function AssistantDictationComposer({
  inputRef,
  value,
  onChange,
  onSend,
  asking,
  onStop,
  embedded = false,
  blocked = false,
  voiceBlocked = blocked,
  badge,
  notice,
  blockedPlaceholder,
  phase,
  elapsedMs,
  levels,
  supported,
  onToggleVoice,
  onCancelVoice,
  onTalk,
  minHeight,
  maxHeight,
}: Props) {
  const { t } = useTranslation();
  const recording = phase === "recording";
  const transcribing = phase === "transcribing";
  const voiceBusy = recording || transcribing;
  const hasText = value.trim().length > 0;
  const showMic = supported && !hasText && !asking;
  const showSend = hasText || asking;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (voiceBusy || asking || !hasText || blocked) return;
    onSend();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!voiceBusy) submit();
    }
  };

  return (
    <form
      className={cn(
        embedded
          ? "bg-card px-4 pb-4 pt-1"
          : "bg-card px-3 pb-3 pt-1",
      )}
      onSubmit={submit}
    >
      <div
        className={cn(
          "rounded-lg border bg-card shadow-xs transition-colors dark:bg-white/5",
          "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25",
          recording
            ? "border-primary/45 ring-2 ring-primary/15"
            : "border-input",
        )}
      >
        {notice ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-t-lg border-b border-border/70 bg-muted/50 px-3.5 py-2.5">
            {notice}
          </div>
        ) : null}
        {recording ? (
          <div className="px-3 pb-2.5 pt-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-primary">
                {t("assistant.voice.listening")}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="tabular-nums text-[11px] text-muted-foreground">
                  {formatVoiceElapsed(elapsedMs)}
                </span>
                <button
                  type="button"
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={t("assistant.voice.cancel")}
                  onClick={() => void onCancelVoice()}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            <VoiceWaveform levels={levels} />

            <div className="mt-2.5 flex items-center gap-2">
              <p className="min-w-0 flex-1 text-[11px] leading-snug text-muted-foreground">
                {t("assistant.voice.tapToFinish")}
              </p>
              <button
                type="button"
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-md",
                  "bg-primary text-primary-foreground shadow-sm",
                  "hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
                aria-label={t("assistant.voice.stop")}
                title={t("assistant.voice.stop")}
                onClick={() => void onToggleVoice()}
              >
                <Mic className="size-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col p-1.5">
            <textarea
              ref={inputRef}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              rows={1}
              maxLength={1000}
              readOnly={transcribing}
              disabled={blocked}
              placeholder={
                transcribing
                  ? t("assistant.voice.transcribing")
                  : blockedPlaceholder
                    ? blockedPlaceholder
                    : t("assistant.placeholder")
              }
              className={cn(
                "w-full min-w-0 resize-none border-0 bg-transparent px-2.5 py-2 text-base leading-snug",
                "placeholder:text-muted-foreground focus-visible:outline-none disabled:cursor-not-allowed sm:text-sm",
                transcribing && "caret-transparent",
              )}
              style={{ minHeight, maxHeight }}
              onKeyDown={onKeyDown}
            />

            {/* Tugmalar matn OSTIDA (shadcn InputGroup): uzun savol butun enni oladi. */}
            <div className="flex items-center justify-end gap-1.5">
            {badge && !transcribing && !asking ? (
              <div className="mr-auto shrink-0 pl-2">{badge}</div>
            ) : null}

            {transcribing ? (
              <div
                className="flex size-9 shrink-0 items-center justify-center rounded-md text-primary"
                aria-label={t("assistant.voice.transcribing")}
              >
                <Loader2 className="size-4 animate-spin" />
              </div>
            ) : asking && onStop ? (
              <button
                type="button"
                onClick={onStop}
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-md",
                  "bg-foreground text-background shadow-sm hover:bg-foreground/85",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
                aria-label={t("assistant.stop")}
                title={t("assistant.stop")}
              >
                <Square className="size-3.5 fill-current" />
              </button>
            ) : showSend ? (
              <button
                type="submit"
                disabled={!hasText || asking || blocked}
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-md",
                  "bg-primary text-primary-foreground shadow-sm",
                  "hover:bg-primary/90 disabled:opacity-40",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
                aria-label={t("assistant.send")}
              >
                {asking ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowUp className="size-4" />
                )}
              </button>
            ) : showMic ? (
              <button
                type="button"
                disabled={asking || voiceBlocked}
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-md",
                  "text-muted-foreground hover:bg-muted hover:text-foreground",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
                aria-label={t("assistant.voice.start")}
                title={t("assistant.voice.start")}
                onClick={() => void onToggleVoice()}
              >
                <Mic className="size-4" />
              </button>
            ) : null}
            {onTalk && !hasText && !asking && !transcribing ? (
              <button
                type="button"
                disabled={voiceBlocked}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium",
                  // Ovoz — qo'shimcha imkoniyat: yashil faqat «Yuborish» da (egasi, 2026-12-24).
                  "bg-foreground/8 text-foreground hover:bg-foreground/14 disabled:opacity-40",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
                title={t("assistant.talk.startHint")}
                onClick={onTalk}
              >
                <AudioLines className="size-4" />
                {t("assistant.talk.start")}
              </button>
            ) : null}
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
