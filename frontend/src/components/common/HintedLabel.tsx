import { useState, type ReactNode } from 'react';
import { CircleHelp } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

/**
 * Matn va undan keyingi belgi. Belgi oxirgi SO'ZGA yopishadi: alohida
 * ustunda turganda matn ikki qatorga tushsa belgi chetga uzilib ketardi.
 */
export function TextWithMark({ text: raw, children }: { text: string; children: ReactNode }) {
  const text = raw.trim();
  const cut = text.lastIndexOf(' ') + 1;
  return (
    <>
      {text.slice(0, cut)}
      <span className="whitespace-nowrap">
        {text.slice(cut)}
        {children}
      </span>
    </>
  );
}

/**
 * Ko'rsatkich nomi va izohli «?» (egasi, 2026-12-23: «?» kartaning chetida,
 * ikonkaga tegishlidek turardi). «?» alohida eksport qilinmaydi — nomga izoh
 * faqat shu qism orqali.
 */
export function HintedLabel({ label, hint }: { label: string; hint?: string }) {
  if (!hint) return <>{label}</>;
  return (
    <TextWithMark text={label}>
      <HintMark text={hint} />
    </TextWithMark>
  );
}

function HintMark({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="tap ml-1 inline-flex size-4 items-center align-[-0.2em] justify-center rounded-full text-muted-foreground/60 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={text}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            // Radix izohi barmoq bosishida ochilmaydi (faqat hover va fokus,
            // iPhone'da tugma fokus ham olmaydi) — telefonda belgi o'lik edi.
            setOpen(true);
          }}
        >
          <CircleHelp className="size-3.5" strokeWidth={2} />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={6}
        className="max-w-[260px] px-3 py-2 text-left text-xs leading-relaxed"
      >
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
