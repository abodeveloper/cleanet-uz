import type { ReactNode } from 'react';
import { StatusGlossaryDialog, type StatusGlossaryVariant } from '@/components/orders/StatusGlossaryDialog';
import { STAFF_GUIDES, type OperatorGuideId } from '@/modules/guide';
import { useAuthStore } from '@/stores/auth-store';
import { GuideButton } from './GuideButton';

/** Operator yo'riqnomasi; boshqa lavozimda `fallback` — sahifaning avvalgi yordami. */
export function OperatorGuideButton({
  now,
  compact,
  glossary,
  fallback = null,
  className,
}: {
  now: OperatorGuideId;
  compact?: boolean;
  glossary?: StatusGlossaryVariant;
  fallback?: ReactNode;
  className?: string;
}) {
  const operator = useAuthStore((s) => s.user?.role) === 'operator';
  if (!operator) return fallback;
  return (
    <GuideButton
      {...STAFF_GUIDES.operator}
      now={now}
      compact={compact}
      className={className}
      extra={glossary ? <StatusGlossaryDialog variant={glossary} className="w-full" /> : null}
    />
  );
}
