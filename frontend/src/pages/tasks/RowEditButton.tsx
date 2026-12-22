import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Karta qatorini o'zgartirish. Telefonda faqat qalam: nomli tugma qiymatga joy
 * qoldirmay, «Kecha 20:42 gacha» uch qatorga bo'linardi (egasi, 2026-12-22).
 */
export function RowEditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={label}
      title={label}
      className="shrink-0 self-center max-sm:size-10 max-sm:p-0"
      onClick={onClick}
    >
      <Pencil className="size-3.5 max-sm:size-4" />
      <span className="max-sm:hidden">{label}</span>
    </Button>
  );
}
