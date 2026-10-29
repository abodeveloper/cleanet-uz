import type { ReactElement } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * Faqat ikonkali tugma uchun izoh — hoverda tugma NIMA qilishini aytadi
 * («Ochish», «Yig'ish», «Nuqson rasmi»). Brauzerning `title` i kech
 * chiqadi, uslubsiz va ba'zan umuman ko'rinmaydi, `aria-label` esa faqat
 * ekran o'quvchiga. Yozuvsiz tugma yozsang — shu bilan o'ra.
 */
export function HintTooltip({
  label,
  side = 'top',
  children,
}: {
  label: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
