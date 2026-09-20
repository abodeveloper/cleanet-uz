import { useMemo } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useFormatDate } from '@/i18n';

/**
 * Oy tanlagich — `YYYY-MM`.
 *
 * Brauzerning `<input type="month">` i ATAYLAB ishlatilmaydi: uning oynasi
 * OS tiliga bog'langan va ilova tilini umuman hisobga olmaydi («September
 * 2026», «Clear», «This month» — o'zbekcha interfeysda ham inglizcha),
 * ko'rinishi esa ilovaning boshqa tanlovlaridan keskin farq qiladi.
 *
 * Oy nomlari loyihaning o'z lug'atidan (`date.months`) olinadi — bu
 * `format-date.ts` dagi qoidaning davomi: `toLocaleDateString` ishlatilmaydi,
 * chunki brauzer o'zbek tilida «2026 M09» kabi natija berishi mumkin.
 */
export function MonthSelect({
  value,
  onChange,
  /** Nechta oy ORQAGA ko'rsatilsin (o'tgan davrni tanlash uchun). */
  monthsBack = 12,
  /**
   * Nechta oy OLDINGA. Odatiy 0: ko'p joyda kelajak oy ma'nosiz (yopish
   * uchun u hali ishlanmagan). Kerak bo'lgan joyda ataylab oshiriladi.
   */
  monthsForward = 0,
  isHidden,
  className,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  monthsBack?: number;
  monthsForward?: number;
  /**
   * `true` qaytgan oy ro'yxatda KO'RSATILMAYDI. Masalan allaqachon
   * yopilgan oy: uni tanlasa server baribir rad etadi, ya'ni ro'yxatda
   * turishi odamni bekorga urinishga majbur qilardi.
   */
  isHidden?: (monthKey: string) => boolean;
  className?: string;
  id?: string;
}) {
  const { formatMonth } = useFormatDate();

  const options = useMemo(() => {
    const now = new Date();
    const out: { value: string; label: string }[] = [];
    for (let i = -monthsBack; i <= monthsForward; i += 1) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      // Tanlangan oy yashirilmaydi — aks holda tanlov bo'sh ko'rinardi.
      if (key !== value && isHidden?.(key)) continue;
      out.push({ value: key, label: formatMonth(d.getFullYear(), d.getMonth()) });
    }
    // Saqlangan qiymat oynadan tashqarida bo'lishi mumkin (eski yozuv) —
    // u holda ro'yxatdan tushib qolmasin, aks holda tanlov bo'sh ko'rinardi.
    if (value && !out.some((o) => o.value === value)) {
      const [y, m] = value.split('-').map(Number);
      if (y && m) {
        out.unshift({ value, label: formatMonth(y, m - 1) });
      }
    }
    return out.reverse();
  }, [formatMonth, isHidden, monthsBack, monthsForward, value]);

  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger id={id} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
