import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogPortal = DialogPrimitive.Portal;

export const DialogOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/**
 * `onOpenAutoFocus` uchun: fokus oynaning o'zida qoladi. Birinchi elementi
 * yozuv maydoni EMAS, tugma bo'lgan oynada u ochilishi bilan yashil halqada
 * ko'rinib, bosilgandek turadi.
 */
export const focusDialogItself = (event: Event) => {
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.focus();
};

type DialogContentProps = React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> & {
  /** Yopish tugmasini ko‘rsatish (default: true). */
  showCloseButton?: boolean;
  /**
   * Tashqi zona / overlay / Escape bosilganda yopilsin.
   * Default false — formalarda tasodifiy yopilish oldini oladi.
   */
  dismissOnOutsideClick?: boolean;
};

/**
 * Shadcn Dialog — flex ustun: header / scroll body / footer.
 * Shadow va focus ring kesilmasligi uchun viewportdan joy qoldiriladi;
 * manfiy margin (-mx/-mb) ishlatilmaydi.
 */
/**
 * Komponent dialog ICHIDA chizilyaptimi. Sahifada oq karta bo'lib turadigan
 * blok dialogda atrofidagi panellarga moslashishi uchun (dialog o'zi oq —
 * uning ichidagi oq karta soya bilan «sahifa ustida sahifa» bo'lib qolardi).
 */
const DialogSurfaceContext = React.createContext(false);

export function useInDialog(): boolean {
  return React.useContext(DialogSurfaceContext);
}

export const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(
  (
    {
      className,
      children,
      showCloseButton = true,
      dismissOnOutsideClick = false,
      onPointerDownOutside,
      onInteractOutside,
      onFocusOutside,
      onEscapeKeyDown,
      ...props
    },
    ref,
  ) => {
    const blockDismiss = (event: Event) => {
      if (!dismissOnOutsideClick) event.preventDefault();
    };

    return (
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            'fixed top-[50%] left-[50%] z-50 flex w-full max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] flex-col gap-0 overflow-hidden rounded-xl border border-border/40 bg-card p-0 text-card-foreground shadow-[var(--shadow-float)] duration-200 outline-none',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
            'sm:max-w-lg',
            className,
          )}
          onPointerDownOutside={(event) => {
            blockDismiss(event);
            onPointerDownOutside?.(event);
          }}
          onInteractOutside={(event) => {
            blockDismiss(event);
            onInteractOutside?.(event);
          }}
          onFocusOutside={(event) => {
            blockDismiss(event);
            onFocusOutside?.(event);
          }}
          onEscapeKeyDown={(event) => {
            blockDismiss(event);
            onEscapeKeyDown?.(event);
          }}
          {...props}
        >
          <DialogSurfaceContext.Provider value>
            {children}
          </DialogSurfaceContext.Provider>
          {showCloseButton ? (
            <DialogPrimitive.Close className="absolute top-3 right-3 z-10 rounded-lg p-2.5 text-muted-foreground opacity-70 transition hover:bg-muted hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring/40">
              <X className="size-4" />
              <span className="sr-only">Yopish</span>
            </DialogPrimitive.Close>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPortal>
    );
  },
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

/**
 * Scrollable body — focus ring kesilmasligi uchun ichki padding.
 */
export function DialogBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-4',
        className,
      )}
      {...props}
    />
  );
}

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'shrink-0 space-y-2 px-6 pt-6 pb-4 pr-12 text-center sm:text-left',
        className,
      )}
      {...props}
    />
  );
}

/** `stacked` — tugmalar ustma-ust: uchta uzun yozuv yonma-yon sig'maydi, uzuni ikki qatorga tushadi. */
export function DialogFooter({
  className,
  stacked,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { stacked?: boolean }) {
  return (
    <div
      className={cn(
        'shrink-0 flex flex-col-reverse gap-2 border-t border-divider bg-card px-6 py-4 sm:flex-row sm:justify-end [&>button]:w-full sm:[&>button]:w-auto',
        stacked &&
          'flex-col sm:flex-col [&>button]:h-auto [&>button]:min-h-11 [&>button]:py-2 [&>button]:whitespace-normal sm:[&>button]:w-full',
        className,
      )}
      {...props}
    />
  );
}

export function DialogTitle({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn(
        'text-lg font-semibold leading-none tracking-tight text-card-foreground',
        className,
      )}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-sm text-muted-foreground break-words', className)}
      {...props}
    />
  );
}
