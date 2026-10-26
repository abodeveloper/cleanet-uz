import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

export const Tabs = TabsPrimitive.Root;

/**
 * Tablar sig'maganda gorizontal suriladi — tanlangan tab doim KO'RINADIGAN
 * joyga suriladi (telefonda u ro'yxat oxirida bo'lsa ekrandan tashqarida
 * qolib, qaysi bo'lim ochiqligi bilinmasdi). Faqat ro'yxatning o'zi
 * suriladi: `scrollIntoView` sahifani ham vertikal siljitib yuborardi.
 */
function useKeepActiveTabVisible(list: HTMLElement | null) {
  React.useEffect(() => {
    if (!list) return;
    const reveal = () => {
      if (list.scrollWidth <= list.clientWidth) return;
      const active = list.querySelector<HTMLElement>('[data-state="active"]');
      if (!active) return;
      const left = active.offsetLeft - list.offsetLeft;
      const right = left + active.offsetWidth;
      if (left < list.scrollLeft) list.scrollLeft = left - 8;
      else if (right > list.scrollLeft + list.clientWidth)
        list.scrollLeft = right - list.clientWidth + 8;
    };
    reveal();
    const observer = new MutationObserver(reveal);
    observer.observe(list, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-state'],
    });
    return () => observer.disconnect();
  }, [list]);
}

export const TabsList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => {
  const [list, setList] = React.useState<HTMLDivElement | null>(null);
  useKeepActiveTabVisible(list);
  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      setList(node);
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  return (
    <TabsPrimitive.List
      ref={setRefs}
      className={cn(
        'inline-flex h-auto w-full items-center gap-1 overflow-x-auto p-1',
        className,
      )}
      {...props}
    />
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

export const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'inline-flex min-h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium text-muted-foreground transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm',
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn('mt-6 focus-visible:outline-none', className)}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;
