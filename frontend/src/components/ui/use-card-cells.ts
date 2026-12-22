import { useLayoutEffect, type RefObject } from 'react';

/** Ikonkali sarlavhada ham faqat matn: `<th>` ichidagi yozuv. */
const headText = (th: Element) => (th.textContent ?? '').trim();

export type CardCellKind = 'title' | 'field' | 'wide' | 'mark';

/**
 * Qatordagi har katakning kartadagi o'rni va ustun nomi. `null` — tartib
 * raqami: kartada ko'rsatilmaydi.
 */
export function cardCells(
  heads: string[],
  cells: { colSpan: number; index?: boolean }[],
): ({ kind: CardCellKind; label: string } | null)[] {
  let column = 0;
  let titled = false;
  return cells.map(({ colSpan, index }) => {
    const label = colSpan > 1 ? '' : (heads[column] ?? '');
    column += colSpan;
    if (index) return null;
    if (colSpan > 1) return { kind: 'wide', label };
    if (!label) return { kind: 'mark', label };
    if (titled) return { kind: 'field', label };
    titled = true;
    return { kind: 'title', label };
  });
}

/** Faqat «—» turgan katak: `Table phoneHideEmpty` da kartaga chiqmaydi. */
const isEmptyCell = (td: Element) =>
  (td.textContent ?? '').trim() === '—' && !td.querySelector('button, a, img, input');

/**
 * Telefonda qator KARTA bo'lganda (`Table phone="cards"`) har katak o'z ustuni
 * nomini ko'tarib yuradi — nom sarlavhadan o'qiladi. Har `TableCell` ga qo'lda
 * `label` yozish rad etildi: ustun qo'shilganda unutilib, nomsiz raqam qolardi.
 */
function labelCells(table: HTMLTableElement) {
  const heads = [...(table.tHead?.rows[0]?.cells ?? [])].flatMap((th) =>
    Array.from({ length: th.colSpan }, () => headText(th)),
  );
  for (const body of table.tBodies) {
    for (const row of body.rows) {
      const cells = [...row.cells];
      const kinds = cardCells(
        heads,
        cells.map((c) => ({ colSpan: c.colSpan, index: c.dataset.cell === 'index' })),
      );
      kinds.forEach((k, i) => {
        if (!k) return;
        cells[i].dataset.cell = k.kind;
        cells[i].dataset.label = k.label;
        cells[i].toggleAttribute('data-empty', isEmptyCell(cells[i]));
      });
    }
  }
}

export function useCardCells(ref: RefObject<HTMLTableElement | null>, enabled: boolean) {
  useLayoutEffect(() => {
    const table = ref.current;
    if (!enabled || !table) return;
    labelCells(table);
    // Faqat qator/katak qo'shilishi kuzatiladi; yuqoridagi yozuv atribut,
    // shuning uchun u o'zini qayta chaqirmaydi.
    const observer = new MutationObserver(() => labelCells(table));
    observer.observe(table, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [ref, enabled]);
}
