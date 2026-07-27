import { SubscriptionStatus } from '../enums';
import { Company } from '../../entities/company.entity';

export type CompanyAccessInfo = Pick<
  Company,
  'subscriptionStatus' | 'isActive'
>;

export function isCompanyAccessAllowed(company: CompanyAccessInfo): boolean {
  if (!company.isActive) {
    return false;
  }

  return (
    company.subscriptionStatus === SubscriptionStatus.ACTIVE ||
    company.subscriptionStatus === SubscriptionStatus.TRIAL
  );
}

export function getCompanyAccessDeniedMessage(
  company: CompanyAccessInfo,
): string {
  switch (company.subscriptionStatus) {
    case SubscriptionStatus.SUSPENDED:
      return "Korxona obunasi to'xtatilgan. To'lov yoki administrator bilan bog'laning.";
    case SubscriptionStatus.CANCELLED:
      return 'Korxona obunasi bekor qilingan.';
    default:
      break;
  }

  if (!company.isActive) {
    return "Korxona faol emas. Administrator bilan bog'laning.";
  }

  return 'Korxonaga kirish taqiqlangan.';
}

export function syncCompanyActiveFlag(
  subscriptionStatus: SubscriptionStatus,
): boolean {
  return (
    subscriptionStatus === SubscriptionStatus.ACTIVE ||
    subscriptionStatus === SubscriptionStatus.TRIAL
  );
}
