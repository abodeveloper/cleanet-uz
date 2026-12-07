import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useFormState } from 'react-hook-form';
import { cn } from '@/lib/utils';
import type { CreateServiceFormData } from '@/modules/services';

/**
 * Formaning kam ochiladigan qismi — yopiq, o'ngda hozirgi qiymati. Ichida
 * xato bo'lsa o'zi ochiladi: yopiq bo'limdagi xato «Saqlash ishlamayapti»
 * bo'lib ko'rinardi.
 */
export function ServiceFormFold({
  title,
  summary,
  warn = false,
  fields,
  children,
}: {
  title: string;
  summary?: string;
  warn?: boolean;
  fields: (keyof CreateServiceFormData)[];
  children: ReactNode;
}) {
  const [toggled, setToggled] = useState(false);
  const { errors } = useFormState<CreateServiceFormData>();
  const open = toggled || fields.some((f) => errors[f]);
  return (
    <section className="border-t border-border/70">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setToggled(!open)}
        className="flex w-full items-center gap-3 py-3 text-left text-sm"
      >
        <span className="flex-1 font-medium">{title}</span>
        {summary ? (
          <span className={cn('text-right text-xs', warn ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
            {summary}
          </span>
        ) : null}
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open ? <div className="space-y-3 pb-4">{children}</div> : null}
    </section>
  );
}
