import { useContext, type ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { InListCardContext, ListTotalContext } from './list-toolbar-context';

/**
 * Ro'yxat kartasi: qidiruv/filtr qatori, jadval va sahifalash — BITTA karta
 * (egasi, 2026-12-20: Buyurtmalardagi ko'rinish hamma ro'yxatda). Odatda
 * `PaginatedListView toolbar` orqali; ro'yxat qo'lda yig'ilgan sahifa o'zi
 * chaqiradi. Qatorlari alohida karta bo'lgan ro'yxat buni ishlatmaydi.
 */
export function ListCard({
  toolbar,
  total,
  footer,
  padded = false,
  split = false,
  children,
}: {
  toolbar?: ReactNode;
  /** Telefon filtr oynasidagi son; berilmasa tashqaridagisi qoladi. */
  total?: number | null;
  footer?: ReactNode;
  /** Jadval emas — xabar yoki bo'sh holat: chetidan joy qoldiriladi. */
  padded?: boolean;
  /** Telefonda qatorlar alohida kartalar (faqat Buyurtmalar). */
  split?: boolean;
  children: ReactNode;
}) {
  const outerTotal = useContext(ListTotalContext);
  return (
    <Card
      className={
        split
          ? 'rounded-none border-0 bg-transparent shadow-none'
          : 'overflow-hidden shadow-[var(--shadow-card)]'
      }
    >
      {toolbar ? (
        <div className={split ? 'pb-3 [&_input]:bg-card' : 'border-b border-divider p-3'}>
          <InListCardContext.Provider value={true}>
            <ListTotalContext.Provider value={total === undefined ? outerTotal : total}>
              {toolbar}
            </ListTotalContext.Provider>
          </InListCardContext.Provider>
        </div>
      ) : null}
      <div className={padded ? cn('p-4', split && 'rounded-xl border border-border/70 bg-card') : undefined}>
        {children}
      </div>
      {footer ? (
        <div className={split ? 'pt-3 empty:hidden' : 'border-t border-divider px-4 py-3 empty:hidden'}>
          {footer}
        </div>
      ) : null}
    </Card>
  );
}
