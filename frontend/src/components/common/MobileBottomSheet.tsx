import type { ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface MobileBottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  /** Tepada scroll qilinmaydigan qism (sarlavha, tugmalar). */
  header?: ReactNode;
  /** Pastki qism — doim ko‘rinadi (masalan Chiqish / input). */
  footer?: ReactNode;
  className?: string;
  /** Scroll zonasi uchun qo‘shimcha class (masalan chat ichki scroll). */
  bodyClassName?: string;
  /** Fon / Escape bosilganda yopilsin (default: true). */
  dismissOnOutsideClick?: boolean;
}

export function MobileBottomSheet({
  open,
  onOpenChange,
  title,
  children,
  header,
  footer,
  className,
  bodyClassName,
  dismissOnOutsideClick = true,
}: MobileBottomSheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dismissOnOutsideClick={dismissOnOutsideClick}
        showCloseButton={false}
        className={cn(
          'fixed inset-x-0 bottom-0 top-auto z-50 flex w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-b-none rounded-t-2xl border-b-0 p-0 shadow-lg',
          'max-h-[min(32rem,calc(100dvh-1rem))]',
          // Planshet kengligida (640–1023px) Dialog'ning `sm:max-w-lg` i
          // qolib, oyna chap chetga yopishib torayib qolardi (rahbar
          // ko'rsatgan, 2026-12-04). Endi markazda, o'qishga qulay kenglikda:
          // `inset-x-0` + `mx-auto` — transform kerak emas (u slide-in
          // animatsiyasi bilan to'qnashardi).
          'sm:mx-auto sm:max-w-2xl',
          'data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
          'data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100',
          'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          className,
        )}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <div className="flex shrink-0 justify-center pt-2.5 pb-1">
          <span
            className="h-1 w-10 rounded-full bg-muted-foreground/25"
            aria-hidden
          />
        </div>
        {header ? <div className="shrink-0">{header}</div> : null}
        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto overscroll-contain',
            footer
              ? 'pb-2'
              : 'pb-[max(1rem,env(safe-area-inset-bottom,0px))]',
            bodyClassName,
          )}
        >
          {children}
        </div>
        {footer ? (
          <div className="shrink-0 border-t border-divider bg-card pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
            {footer}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
