import type { SubscriptionStatus } from '../schemas/company.schema';

export interface Company {
  id: string;
  name: string;
  phone: string | null;
  logoUrl: string | null;
  subscriptionStatus: SubscriptionStatus;
  isActive: boolean;
  createdAt: string;
}

export interface CompanyStats {
  total: number;
  active: number;
  trial: number;
}

export interface CreateCompanyResponse {
  company: Company;
  initialAdmin: {
    fullName: string;
    phone: string;
    temporaryPassword: string;
  };
}
