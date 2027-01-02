import { useNavigate } from 'react-router-dom';
import { CalendarX2 } from 'lucide-react';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { PageHeader } from '@/components/common';
import { CashCloseHistory } from '@/components/finance/CashCloseHistory';
import { useTranslation } from '@/i18n';

/**
 * «Kassa yopishlari» — rahbarning TAHLIL sahifasi: qaysi kunda kassa
 * yopilgan, farq chiqqanmi, kim yopgan, nega va xodimdan undirilganmi.
 *
 * Joyi — «Moliya»da, «Kunlik yopish»ning bevosita OSTIDA: bu kassa ishining
 * davomi, tahlil hisoboti emas. Ilgari u «Kunlik yopish» ichidagi «Tarix»
 * tab edi (kunlik ish bilan aralashib ketardi), keyin «Hisobotlar»ga
 * ko'chirilgan edi (foydalanuvchi: «nega hisobotlarga tiqilgan?»). Qator
 * bosilsa o'sha kun «Kunlik yopish»da ochiladi.
 */
export function ClosedDaysPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.closedDays')}
        description={t('finance.cashClose.history.pageDescription')}
        icon={CalendarX2}
        help={(compact) => <StaffGuideButton now={{ cashier: 'correct', owner: 'shortage' }} money compact={compact} />}
      />
      <CashCloseHistory
        onOpenDay={(date, placeId) =>
          navigate(`/finance/cash-close?date=${date}&placeId=${placeId}`)
        }
      />
    </div>
  );
}
