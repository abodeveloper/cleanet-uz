import { Skeleton } from '@/components/ui/skeleton';

/**
 * Murojaatlar ro'yxati yuklanayotganda — QATOR SHAKLIDA (avatar, ism va
 * vaqt, xabar, holat va mas'ul), umumiy «Ma'lumot yuklanmoqda» emas.
 * Rahbar: «chat bo'lsa chatga mos loading qo'y» (2026-11-22). Qatorlar
 * `RequestRow` bilan bir o'lchamda — ma'lumot kelganda ro'yxat sakramaydi.
 */
export function InboxListLoading({ rows = 6 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} aria-hidden className="flex gap-2.5 px-3 py-2.5">
          <Skeleton className="mt-0.5 size-10 shrink-0 rounded-full" />
          <span className="min-w-0 flex-1 space-y-2 pt-0.5">
            <span className="flex items-center gap-2">
              <Skeleton className="h-3.5" style={{ width: `${45 + ((i * 17) % 25)}%` }} />
              <Skeleton className="ml-auto h-3 w-10" />
            </span>
            <Skeleton className="h-3" style={{ width: `${60 + ((i * 23) % 30)}%` }} />
            <span className="flex items-center gap-2">
              <Skeleton className="size-2 rounded-full" />
              <Skeleton className="h-2.5 w-20" />
              <Skeleton className="ml-auto h-2.5 w-16" />
            </span>
          </span>
        </li>
      ))}
      <li className="sr-only" role="status">
        …
      </li>
    </>
  );
}

/** Yozishma yuklanmoqda — chap (mijoz) va o'ng (biz) pufakchalar shaklida. */
export function ChatThreadLoading({ bubbles = 5 }: { bubbles?: number }) {
  return (
    <div aria-hidden className="grid gap-3 py-2">
      {Array.from({ length: bubbles }, (_, i) => {
        const mine = i % 2 === 1;
        return (
          <div key={i} className={mine ? 'flex justify-end' : 'flex justify-start'}>
            <Skeleton
              className={mine ? 'h-10 rounded-2xl rounded-br-md bg-primary/15' : 'h-10 rounded-2xl rounded-bl-md'}
              style={{ width: `${38 + ((i * 19) % 30)}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}

/**
 * Murojaat ish joyi ochilmoqda — sarlavha, yozishma, yozish maydoni va o'ng
 * ustun shaklida (ilgari bo'sh joyda yolg'iz «…» turardi).
 */
export function RequestWorkspaceLoading() {
  return (
    <div aria-hidden className="flex min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4">
        <div className="flex items-center gap-3 border-b border-border/60 pb-3">
          <Skeleton className="size-9 rounded-full" />
          <span className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3 w-24" />
          </span>
        </div>
        <div className="flex-1">
          <ChatThreadLoading />
        </div>
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
      <div className="hidden w-80 shrink-0 space-y-3 border-l border-border/60 p-4 xl:block">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-3.5 w-1/2" />
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    </div>
  );
}
