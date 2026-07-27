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

/** Select / Popover / Dropdown ochiq bo‘lsa (yoki bosish shu qatlamda) — modal yopilmasin. */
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

export const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({
  className,
  children,
  onPointerDownOutside,
  onInteractOutside,
  onFocusOutside,
  onEscapeKeyDown,
  ...props
}, ref) => {
  return (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed z-50 grid w-full max-w-[calc(100vw-2rem)] gap-4 overflow-x-hidden bg-card shadow-[var(--shadow-float)] duration-200',
        'max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:max-h-[92dvh] max-sm:translate-x-0 max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-t-lg max-sm:rounded-b-none max-sm:p-5 max-sm:pb-8',
        'sm:left-1/2 sm:top-1/2 sm:max-h-[90vh] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:overflow-y-auto sm:rounded-lg sm:p-6',
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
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
      <DialogPrimitive.Close className="absolute right-4 top-4 rounded-lg p-1 text-muted-foreground opacity-70 transition hover:bg-muted hover:opacity-100 focus:outline-none">
        <X size={18} />
        <span className="sr-only">Yopish</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col gap-1.5 text-center sm:text-left', className)}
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
      className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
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
      className={cn('text-lg font-semibold leading-none tracking-tight', className)}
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
