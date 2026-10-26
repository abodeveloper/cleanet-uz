import { ChevronRight, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { usePendingHandovers } from '@/modules/payments/hooks/usePayments';

/**
 * Xodimlar QO'LIDAGI naqd — haydovchi va boshqalar yig'gan, hali kassada
 * qabul qilinmagan pul. U hech qaysi kassada emas va «Korxonadagi jami
 * pul»ga kirmaydi, shuning uchun alohida qator: aks holda rahbar «pul
 * qayerda?» degan savolga «Kassalar»dan to'liq javob olmasdi. Pul yo'q
 * bo'lsa chizilmaydi.
 */
export function StaffCashStrip({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  // Qabul qilish ro'yxati faqat rahbar va kassirga ochiq (server ham shunday).
  const { data = [] } = usePendingHandovers(enabled);
  const cash = data.filter((p) => p.paymentMethod === 'cash');
  const amount = cash.reduce((s, p) => s + Number(p.amount), 0);
  if (!enabled || amount < 0.01) return null;
  const people = new Set(cash.map((p) => p.collectedBy?.id ?? p.collectedBy?.fullName)).size;

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 sm:px-5">
        <div className="flex min-w-0 flex-1 basis-[16rem] items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
            <Truck className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{t('cashboxes.staffCash.title', { count: people })}</p>
            <p className="text-sm text-muted-foreground">{t('cashboxes.staffCash.hint')}</p>
          </div>
        </div>
        <p className="flex-1 text-lg font-bold tabular-nums sm:flex-none">{formatMoney(amount)}</p>
        <Button asChild variant="outline">
          <Link to="/cash-handover">
            {t('cashboxes.staffCash.action')}
            <ChevronRight className="size-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
