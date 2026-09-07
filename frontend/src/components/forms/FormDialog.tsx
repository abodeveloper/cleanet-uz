import type { ReactNode } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { useFormState } from 'react-hook-form';
import { AlertCircle } from 'lucide-react';
import { Form } from '@/components/ui/form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface FormDialogProps<T extends FieldValues> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  form: UseFormReturn<T>;
  onSubmit: (data: T) => void | Promise<void>;
  submitLabel?: string;
  loadingLabel?: string;
  isSubmitting?: boolean;
  error?: string;
  children: ReactNode;
  className?: string;
}

// Generik: `Control<T>` invariant, shuning uchun `Control<FieldValues>` ga
// qotirilsa har bir chaqiruvchi forma tipida to'qnashadi.
function FormDialogErrorAlert<T extends FieldValues>({
  control,
  fallbackError,
}: {
  control: UseFormReturn<T>['control'];
  fallbackError?: string;
}) {
  const { errors } = useFormState({ control });
  const formError =
    typeof errors.root?.message === 'string'
      ? errors.root.message
      : typeof errors.lines?.message === 'string'
        ? errors.lines.message
        : typeof errors.waiveReason?.message === 'string'
          ? errors.waiveReason.message
          : typeof errors.waiveType?.message === 'string'
            ? errors.waiveType.message
            : fallbackError;

  if (!formError) return null;

  return (
    <Alert variant="destructive">
      <AlertCircle className="size-4" />
      <AlertDescription>{formError}</AlertDescription>
    </Alert>
  );
}

export function FormDialog<T extends FieldValues>({
  open,
  onOpenChange,
  title,
  description,
  form,
  onSubmit,
  submitLabel = 'Saqlash',
  loadingLabel = 'Saqlanmoqda...',
  isSubmitting = false,
  error,
  children,
  className,
}: FormDialogProps<T>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={className}>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              {description && (
                <DialogDescription>{description}</DialogDescription>
              )}
            </DialogHeader>
            <DialogBody className="min-w-0 space-y-4">
              {open ? children : null}
              <FormDialogErrorAlert control={form.control} fallbackError={error} />
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Bekor qilish
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? loadingLabel : submitLabel}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
