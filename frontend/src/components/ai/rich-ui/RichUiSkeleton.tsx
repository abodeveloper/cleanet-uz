import { Skeleton } from '@/components/ui/skeleton';
import type { RichUiPart } from '@/modules/ai-assistant/rich-ui-outline';

/** Kunlik ustunlar kabi notekis — grafik kutilayotgani ko'rinib tursin. */
const BARS = [52, 68, 44, 80, 96, 88, 64];

/**
 * Vizual blok kelguncha uning SHAKLI: grafik o'rnida ustunlar, jadval o'rnida
 * qatorlar, kartalar o'rnida kartalar. O'lchamlar tayyor blokniki bilan bir xil
 * (`RichUiView`), shuning uchun almashganda chat sakramaydi. Bir xil kulrang
 * to'rtburchak rad etildi: u hech narsaga o'xshamas edi (egasi, 2026-12-23).
 */
export function RichUiSkeleton({ parts }: { parts: RichUiPart[] }) {
  return (
    <div className="space-y-3" data-ui-skeleton aria-hidden>
      {(parts.length ? parts : [{ kind: 'text' } as const]).map((part, i) => {
        switch (part.kind) {
          case 'chart':
            return (
              <div key={i}>
                <Skeleton className="h-5 w-36 motion-reduce:animate-none" />
                <div className="mt-4 flex h-[286px] items-end justify-around border-b border-border/60 px-4">
                  {BARS.map((h, j) => (
                    <Skeleton
                      key={j}
                      className="w-4 rounded-b-none motion-reduce:animate-none"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
                <div className="flex h-[38px] items-end justify-center">
                  <Skeleton className="h-3 w-20 motion-reduce:animate-none" />
                </div>
              </div>
            );
          case 'table':
            return (
              <div key={i}>
                <Skeleton className="h-5 w-36 motion-reduce:animate-none" />
                <div className="mt-4 overflow-hidden rounded-2xl border border-border/70">
                  {Array.from({ length: part.rows + 1 }, (_, j) => (
                    <div
                      key={j}
                      className="flex h-11 items-center justify-between gap-6 border-t border-border/60 px-3 first:border-t-0"
                    >
                      <Skeleton className="h-3.5 w-2/5 motion-reduce:animate-none" />
                      <Skeleton className="h-3.5 w-1/5 motion-reduce:animate-none" />
                    </div>
                  ))}
                </div>
              </div>
            );
          case 'cards':
            return (
              <div key={i} className="grid grid-cols-2 gap-3">
                {Array.from({ length: part.count }, (_, j) => (
                  <div
                    key={j}
                    className="flex h-[98px] flex-col justify-between rounded-2xl border border-border/70 p-2.5"
                  >
                    <Skeleton className="size-9 motion-reduce:animate-none" />
                    <Skeleton className="h-4 w-1/2 motion-reduce:animate-none" />
                  </div>
                ))}
              </div>
            );
          default:
            return (
              <div key={i} className="space-y-2.5 py-1">
                <Skeleton className="h-3.5 w-11/12 motion-reduce:animate-none" />
                <Skeleton className="h-3.5 w-3/4 motion-reduce:animate-none" />
              </div>
            );
        }
      })}
    </div>
  );
}
