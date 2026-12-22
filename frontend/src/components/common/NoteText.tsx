import { savedNote } from '@/modules/text/join-text';
import { cn } from '@/lib/utils';
import { quoteNote } from '@/modules/payroll/note-text';

/**
 * ODAM yozgan izoh — «…» ichida, biroz so'nik.
 *
 * Tizim matni («1 ta buyurtma yopildi») bilan kassir yozgan izoh («Smenaga
 * yarim soat kech qoldi») bir xil ko'rinardi va qaysi biri kimning so'zi
 * ekani bilinmasdi. Kursiv ATAYLAB emas: shrift (Inter) kursivsiz
 * yuklanadi va brauzer harflarni sun'iy qiyshaytirardi; o'zbek qo'shtirnog'i
 * esa «bu kimningdir so'zi» degan ma'noni o'zi beradi.
 *
 * Faqat YORLIQSIZ turgan izohga — «Izoh:» yorlig'i bor joyda ortiqcha.
 */
export function NoteText({ children, className }: { children: string; className?: string }) {
  return <span className={cn('text-muted-foreground', className)}>{quoteNote(savedNote(children))}</span>;
}
