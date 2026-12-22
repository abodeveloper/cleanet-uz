import { useCallback, useEffect, useRef, useState } from 'react';

/** Shundan yaqin bo'lsa odam «pastda» — chat yangi qatorga ergashadi. */
const NEAR_PX = 40;
/** «Pastga» tugmasi shundan uzoqda chiqadi. */
const AWAY_PX = 240;
/** Ochilgandan keyin shuncha vaqt ergashish harakatsiz (grafiklar yuklanadi). */
const SETTLE_MS = 1000;

const gapOf = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight;

/**
 * Chat pastga ergashadi — MAZMUN o'lchami o'zgarganda (matn, grafik, tugmalar),
 * qaysi komponent o'zgarganiga qaramay. Odam yuqoriga chiqsa — darhol to'xtaydi
 * va o'zi pastga qaytmaguncha tortib tushirmaydi. Ilgari har bosqich va hatto 👍
 * bosilishi ham chatni pastga otardi, grafik ostidagi matn esa ko'rinmay qolardi.
 *
 * `active` — suhbat ko'rinib turibdi (ro'yxat yoki bo'sh ekran emas).
 */
export function useStickToBottom(active: boolean) {
  const listEl = useRef<HTMLDivElement | null>(null);
  // Holatda ham: panel ochilganda element keyin paydo bo'ladi, kuzatuvchi
  // shundan keyin ulanadi.
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [away, setAway] = useState(false);
  const pinned = useRef(true);
  const lastTop = useRef(0);
  const settleUntil = useRef(0);
  const frame = useRef(0);

  const listRef = useCallback((el: HTMLDivElement | null) => {
    listEl.current = el;
    setList(el);
  }, []);

  const follow = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const still =
      performance.now() < settleUntil.current ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = () => {
      const el = listEl.current;
      if (!el || !pinned.current) return;
      const gap = gapOf(el);
      if (gap < 1) return;
      el.scrollTop += still ? gap : Math.max(1, Math.ceil(gap * 0.22));
      if (!still) frame.current = requestAnimationFrame(step);
    };
    step();
  }, []);

  const onScroll = useCallback(() => {
    const el = listEl.current;
    if (!el) return;
    const gap = gapOf(el);
    // Mazmun qisqarganda ham `scrollTop` kamayadi, lekin unda oraliq nol.
    if (gap < NEAR_PX) pinned.current = true;
    else if (el.scrollTop < lastTop.current - 1) pinned.current = false;
    lastTop.current = el.scrollTop;
    setAway(gap > AWAY_PX && !pinned.current);
  }, []);

  useEffect(() => {
    if (!list || !content || !active) return;
    const observer = new ResizeObserver(() => {
      follow();
      setAway(gapOf(list) > AWAY_PX && !pinned.current);
    });
    observer.observe(content);
    // Yozish maydoni o'sganda yoki klaviatura chiqqanda ham oxiri ko'rinsin.
    observer.observe(list);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [list, content, active, follow]);

  /** Suhbat ochildi — darhol oxiridan. */
  const jump = useCallback(() => {
    pinned.current = true;
    settleUntil.current = performance.now() + SETTLE_MS;
    follow();
  }, [follow]);

  /** Savol yuborildi yoki «Pastga» bosildi — yana ergashadi. */
  const pin = useCallback(() => {
    pinned.current = true;
    settleUntil.current = 0;
    setAway(false);
    follow();
  }, [follow]);

  const toTop = useCallback(() => {
    pinned.current = false;
    if (listEl.current) listEl.current.scrollTop = 0;
  }, []);

  return { listRef, contentRef: setContent, onScroll, away, jump, pin, toTop };
}
