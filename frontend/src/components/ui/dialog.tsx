import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isRadixSelectOpen } from '@/components/ui/select';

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

/** Select / Popover / Dropdown ochiq bo‘lsa — modal yopilmasin. */
function shouldIgnoreDialogDismiss(target: EventTarget | null) {
  if (isRadixSelectOpen()) return true;

  const element = target as HTMLElement | null;
  if (
    element?.closest('[data-radix-popper-content-wrapper]') ||
    element?.closest('[data-radix-select-content]') ||
    element?.closest('[data-radix-select-viewport]') ||
    element?.closest('[data-radix-popover-content]') ||
    element?.closest('[data-radix-dropdown-menu-content]') ||
    element?.closest('[data-radix-menu-content]') ||
    element?.closest('[role="listbox"]')
  ) {
    return true;
  }

  return Boolean(
    document.querySelector('[data-radix-popover-content][data-state="open"]') ||
      document.querySelector(
        '[data-radix-dropdown-menu-content][data-state="open"]',
      ) ||
      document.querySelector('[data-radix-menu-content][data-state="open"]') ||
      document.querySelector('[data-radix-popper-content-wrapper]'),
  );
}

/** Ichki modal ochiq bo‘lsa pastki modal dismiss qilinmasin. */
function isNotTopmostDialog(contentEl: HTMLElement) {
  const open = document.querySelectorAll<HTMLElement>(
    '[role="dialog"][data-state="open"]',
  );
  if (open.length <= 1) return false;
  return open[open.length - 1] !== contentEl;
}

type DialogContentProps = React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> & {
  /** Yopish tugmasini ko‘rsatish (default: true). */
  showCloseButton?: boolean;
};

/**
 * Shadcn Dialog — flex ustun: header / scroll body / footer.
 * Shadow va focus ring kesilmasligi uchun viewportdan joy qoldiriladi;
 * manfiy margin (-mx/-mb) ishlatilmaydi.
 */
export const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(
  (
    {
      className,
      children,
      showCloseButton = true,
      onPointerDownOutside,
      onInteractOutside,
      onFocusOutside,
      onEscapeKeyDown,
      ...props
    },
    ref,
  ) => {
    return (
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            'fixed top-[50%] left-[50%] z-50 flex w-full max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] flex-col gap-0 overflow-hidden rounded-xl border border-border bg-card p-0 text-card-foreground shadow-[var(--shadow-float)] duration-200 outline-none',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
            'sm:max-w-lg',
            className,
          )}
          onPointerDownOutside={(event) => {
            const content = event.currentTarget as HTMLElement;
            if (isNotTopmostDialog(content)) {
              event.preventDefault();
            }
            const originalTarget =
              (event.detail as { originalEvent?: Event } | undefined)
                ?.originalEvent?.target ?? event.target;
            if (shouldIgnoreDialogDismiss(originalTarget)) {
              event.preventDefault();
            }
            onPointerDownOutside?.(event);
          }}
          onInteractOutside={(event) => {
            const content = event.currentTarget as HTMLElement;
            if (isNotTopmostDialog(content)) {
              event.preventDefault();
            }
            const originalTarget =
              (event.detail as { originalEvent?: Event } | undefined)
                ?.originalEvent?.target ?? event.target;
            if (shouldIgnoreDialogDismiss(originalTarget)) {
              event.preventDefault();
            }
            onInteractOutside?.(event);
          }}
          onFocusOutside={(event) => {
            const content = event.currentTarget as HTMLElement;
            if (isNotTopmostDialog(content)) {
              event.preventDefault();
            }
            if (shouldIgnoreDialogDismiss(event.target)) {
              event.preventDefault();
            }
            onFocusOutside?.(event);
          }}
          onEscapeKeyDown={(event) => {
            const content = event.currentTarget as HTMLElement;
            if (isNotTopmostDialog(content) || shouldIgnoreDialogDismiss(null)) {
              event.preventDefault();
            }
            onEscapeKeyDown?.(event);
          }}
          {...props}
        >
          {children}
          {showCloseButton ? (
            <DialogPrimitive.Close className="absolute top-4 right-4 z-10 rounded-lg p-1.5 text-muted-foreground opacity-70 transition hover:bg-muted hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring/40">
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

export function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'shrink-0 flex flex-col-reverse gap-2 border-t border-border bg-card px-6 py-4 sm:flex-row sm:justify-end',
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
