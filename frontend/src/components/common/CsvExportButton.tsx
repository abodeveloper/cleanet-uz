import { Download } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  downloadExcelTable,
  formatPeriodLabel,
  type ExportRow,
  type ExportValue,
} from '@/lib/csv-export';

type Props = {
  filename: string;
  title: string;
  /** Davr: from/to ISO yoki YYYY-MM-DD */
  from?: string | Date | null;
  to?: string | Date | null;
  headers: string[];
  rows: ExportRow[];
  disabled?: boolean;
  /** Boshqa action tugmalar bilan bir xil balandlik (default = h-10) */
  size?: ButtonProps['size'];
  variant?: ButtonProps['variant'];
  className?: string;
};

/**
 * Ekrandagi jadvalni Excelga yuklaydi.
 * Faqat oddiy jadval: bitta sarlavha qatori + ma'lumot qatorlari.
 */
export function CsvExportButton({
  filename,
  title,
  from,
  to,
  headers,
  rows,
  disabled,
  size = 'default',
  variant = 'outline',
  className,
}: Props) {
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn(
        'h-auto min-h-10 w-full self-stretch sm:w-auto',
        className,
      )}
      disabled={disabled || rows.length === 0}
      onClick={() =>
        downloadExcelTable({
          filename,
          title,
          subtitle: formatPeriodLabel(from, to),
          headers,
          rows,
        })
      }
    >
      <Download className="size-4" />
      Excelga yuklash
    </Button>
  );
}

export type { ExportRow, ExportValue };
