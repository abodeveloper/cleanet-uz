import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { UserRound } from 'lucide-react';
import { PageHeader, LoadingState } from '@/components/common';
import { OwnerAccountCard } from '@/components/finance/OwnerAccountCard';
import { OwnerMovementsList } from '@/components/finance/OwnerMovementsList';
import { SectionHeading } from '@/pages/dashboard/_components';
import { useTranslation } from '@/i18n';
import { sortMoneyPlaces, useMoneyPlaces } from '@/modules/money';

/**
 * «Rahbar hisobi» (`/finance/owner`, faqat rahbar) — rahbarning O'Z
 * savollari: foydadan qancha oldim, yana qancha olsam bo'ladi, korxona
 * kimga qarzdor va kim korxonaga qarzdor.
 *
 * Ilgari bular «Kassalar»da (pul JISMONAN qayerda turibdi?) aralashib
 * turardi: bitta sahifada ikki xil savol, rahbar olgan pul esa
 * «Topshirishlar» tabida — u topshirish bo'lmasa ham. Foydalanuvchi buni
 * «bir-biriga aloqasi yo'q narsalar qorishib ketgan» deb ko'rsatgan edi.
 */
export function OwnerAccountPage() {
  const { t } = useTranslation();
  const { data: places, isLoading } = useMoneyPlaces();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav.ownerAccount')}
        description={t('cashboxes.owner.pageDescription')}
        icon={UserRound}
        help={(compact) => <StaffGuideButton now={{ owner: 'take' }} money compact={compact} />}
      />
      {isLoading ? <LoadingState kind="data" /> : <OwnerAccountCard places={sortMoneyPlaces(places ?? [])} />}
      <section className="space-y-3">
        <SectionHeading>{t('cashboxes.owner.historyTitle')}</SectionHeading>
        <OwnerMovementsList />
      </section>
    </div>
  );
}
