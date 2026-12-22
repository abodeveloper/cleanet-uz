import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Telefonda 48 px (barmoq uchun), kompyuterda 44 px. Ko'rinishi — oddiy `Input`. */
export const LOGIN_INPUT = 'h-12 sm:h-11';

export function LoginHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-6 sm:mb-7">
      <h1 className="text-[26px] leading-tight font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>}
    </div>
  );
}

export function LoginSubmit({
  pending,
  label,
  pendingLabel,
  disabled,
}: {
  pending: boolean;
  label: string;
  pendingLabel: string;
  disabled?: boolean;
}) {
  return (
    <Button
      type="submit"
      size="lg"
      className="h-12 w-full text-base sm:h-11 sm:text-[15px]"
      disabled={pending || disabled}
    >
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending ? pendingLabel : label}
    </Button>
  );
}
