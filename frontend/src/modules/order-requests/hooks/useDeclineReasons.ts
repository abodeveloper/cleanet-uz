import { useMemo } from 'react';
import { useTranslation } from '@/i18n';
import { useCompanyBranding } from '@/modules/companies/hooks/useCompanyBranding';
import { declineReasonName, declineReasonOptions } from '../utils/decline-reasons';

/**
 * Voz kechish sabablari shu korxonada: tanlash ro'yxati va kod → nom.
 * Hamma joy shundan oladi — `t('orderRequests.declineReasons.…')` korxona
 * o'zi qo'shgan sababda kalitning o'zini ko'rsatib qo'yardi.
 */
export function useDeclineReasons() {
  const { t } = useTranslation();
  const { data } = useCompanyBranding();
  const reasons = data?.leadDeclineReasons;
  return useMemo(
    () => ({
      options: declineReasonOptions(reasons, t),
      name: (code: string) => declineReasonName(code, reasons, t),
    }),
    [reasons, t],
  );
}
