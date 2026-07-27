import { Delete } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '0', 'del'] as const;

interface ShortIdInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  submitLabel?: string;
  isSubmitting?: boolean;
  className?: string;
}

export function ShortIdInput({
  value,
  onChange,
  onSubmit,
  placeholder = '1055-1',
  submitLabel = 'Qidirish',
  isSubmitting = false,
  className,
}: ShortIdInputProps) {
  const handlePress = (key: (typeof KEYS)[number]) => {
    if (key === 'del') {
      onChange(value.slice(0, -1));
      return;
    }
    if (key === '-') {
      if (value.includes('-')) return;
      onChange(value + '-');
      return;
    }
    onChange(value + key);
  };

  return (
    <div className={cn('space-y-4', className)}>
      <div className="rounded-xl border bg-muted/40 px-4 py-6 text-center">
        <p className="font-mono text-3xl font-bold tracking-widest text-primary">
          {value || (
            <span className="text-muted-foreground/50">{placeholder}</span>
          )}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((key) => (
          <Button
            key={key}
            type="button"
            variant="outline"
            className="h-14 text-xl font-semibold"
            onClick={() => handlePress(key)}
          >
            {key === 'del' ? <Delete className="size-5" /> : key}
          </Button>
        ))}
      </div>

      <Button
        type="button"
        className="h-12 w-full text-base"
        onClick={onSubmit}
        disabled={isSubmitting || !value.trim()}
      >
        {submitLabel}
      </Button>
    </div>
  );
}
