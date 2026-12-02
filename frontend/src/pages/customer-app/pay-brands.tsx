import { cn } from '@/lib/utils';
import { PAY_BRANDS } from './pay-brand-data';

/**
 * To'lov tizimlarining rasmiy logotiplari (`public/payment-brands/`) — OQ
 * plastinkada: Click logotipidagi matn qora, qorong'i mavzuda yo'qolardi
 * (korxona logotipi ham shunday plastinkada turadi).
 */
export function PayBrandLogo({ id, size = 'md', dim }: { id: string; size?: 'sm' | 'md'; dim?: boolean }) {
  const brand = PAY_BRANDS[id];
  if (!brand) return null;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-white ring-1 ring-black/5',
        size === 'md' ? 'h-11 w-[84px] rounded-[12px] px-2.5' : 'h-6 w-12 rounded-[7px] px-1.5',
        dim && 'opacity-45 grayscale',
      )}
    >
      <img src={brand.src} alt={brand.name} className="max-h-full w-full object-contain" draggable={false} />
    </span>
  );
}
