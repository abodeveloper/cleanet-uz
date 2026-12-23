import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@/lib/utils';
import {
  createOverlayLayerId,
  isTopOverlayLayer,
  setOverlayLayerOpen,
} from '@/lib/overlay-dismiss-guard';

type PopoverProps = React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Root>;

/**
 * Radix Root ustiga o'ram: popover modal ichida ochilsa, uni yopish uchun
 * bosilgan klik modalni ham yopib yubormasin
 * (`lib/overlay-dismiss-guard.ts`).
 *
 * Escape ni o'zimiz ushlaymiz: Dialog va Popover Radix qatlamining ikki xil
 * nusxasidan ishlaydi, Dialog hodisani avval olib `preventDefault` qiladi va
 * Popover yopilmay qolardi. Nusxalarni birlashtirish — paketlarni o'zgartirish.
 */
export function Popover({ open, defaultOpen = false, onOpenChange, ...props }: PopoverProps) {
  const idRef = React.useRef<symbol>(createOverlayLayerId());
  const [ownOpen, setOwnOpen] = React.useState(defaultOpen);
  const shown = open ?? ownOpen;

  const change = (next: boolean) => {
    setOverlayLayerOpen(idRef.current, next);
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  const changeRef = React.useRef(change);
  React.useEffect(() => {
    changeRef.current = change;
  });

  React.useEffect(() => {
    if (!shown) return;
    const id = idRef.current;
    setOverlayLayerOpen(id, true);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !isTopOverlayLayer(id)) return;
      event.preventDefault();
      event.stopPropagation();
      changeRef.current(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      setOverlayLayerOpen(id, false);
    };
  }, [shown]);

  return (
    <>
      {shown ? <PopoverFocusBridge /> : null}
      <PopoverPrimitive.Root {...props} open={shown} onOpenChange={change} />
    </>
  );
}

/**
 * Modal fokusni o'zida ushlab turadi va (nusxa boshqa bo'lgani uchun) ustidagi
 * popoverni begona deb biladi: kalendarga klaviatura bilan kirib bo'lmasdi.
 * Popover ichiga o'tgan fokus modalning `document` dagi kuzatuvchisiga bormaydi.
 */
function usePopoverKeepsFocus() {
  React.useEffect(() => {
    const inPopover = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest('[data-popover-content]'));
    const onFocusIn = (event: FocusEvent) => {
      if (inPopover(event.target)) event.stopPropagation();
    };
    const onFocusOut = (event: FocusEvent) => {
      if (inPopover(event.relatedTarget)) event.stopPropagation();
    };
    document.body.addEventListener('focusin', onFocusIn);
    document.body.addEventListener('focusout', onFocusOut);
    return () => {
      document.body.removeEventListener('focusin', onFocusIn);
      document.body.removeEventListener('focusout', onFocusOut);
    };
  }, []);
}

function PopoverFocusBridge() {
  usePopoverKeepsFocus();
  return null;
}
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;

export const PopoverContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = 'center', sideOffset = 4, collisionPadding = 8, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      data-popover-content
      align={align}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn(
        // Modal `body` da bosishni o'chiradi; nusxa boshqa — o'zimiz yoqamiz.
        'pointer-events-auto z-[100] w-72 rounded-xl bg-popover p-4 text-popover-foreground shadow-[var(--shadow-float)] outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
        className,
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = PopoverPrimitive.Content.displayName;
