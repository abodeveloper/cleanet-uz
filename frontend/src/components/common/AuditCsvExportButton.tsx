import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, type PaginatedResponse } from '@/api';
import {
  downloadExcelTable,
  formatPeriodLabel,
  type ExportRow,
} from '@/lib/csv-export';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import { cn } from '@/lib/utils';

/** Backend PaginationQueryDto @Max(100) — shuning uchun sahifalab olamiz. */
const PAGE_LIMIT = 100;

type Props<T> = {
  filename: string;
  title: string;
  url: string;
  params?: Record<string, string | number | undefined>;
  headers: string[];
  mapRow: (row: T) => ExportRow;
  from?: string | null;
  to?: string | null;
  className?: string;
};

/**
 * Audit sahifalari: joriy filtr bo‘yicha bazadagi barcha mos yozuvlarni Excelga yuklaydi.
 */
export function AuditCsvExportButton<T>({
  filename,
  title,
  url,
  params,
  headers,
  mapRow,
  from,
  to,
  className,
}: Props<T>) {
  const [loading, setLoading] = useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      className={cn(
        'phone-icon',
        className,
      )}
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        try {
          const collected: T[] = [];
          let page = 1;
          let totalPages = 1;

          do {
            const { data } = await api.get<PaginatedResponse<T>>(url, {
              params: { ...params, page, limit: PAGE_LIMIT },
            });
            collected.push(...(data.data ?? []));
            totalPages = Math.max(1, data.meta?.totalPages ?? 1);
            page += 1;
          } while (page <= totalPages);

          if (collected.length === 0) {
            appToast.error('Yuklab olish uchun yozuv yo‘q');
            return;
          }

          downloadExcelTable({
            filename,
            title,
            subtitle: formatPeriodLabel(from, to),
            headers,
            rows: collected.map(mapRow),
          });
          toast.success(`${collected.length} ta yozuv Excelga yuklandi`);
        } catch (error) {
          appToast.error(
            getErrorMessage(error) ?? 'Excel yuklab bo‘lmadi',
          );
        } finally {
          setLoading(false);
        }
      }}
    >
      {loading ? <Loader2 className="size-4 animate-spin sm:hidden" /> : null}
      <Download className={cn('size-4', loading && 'max-sm:hidden')} />
      <span>{loading ? '…' : 'Excelga yuklash'}</span>
    </Button>
  );
}
