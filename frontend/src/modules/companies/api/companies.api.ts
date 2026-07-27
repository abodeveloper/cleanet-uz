import { api } from '@/api';
import type {
  CreateCompanyFormData,
  UpdateCompanyStatusFormData,
} from '../schemas/company.schema';
import type {
  Company,
  CompanyStats,
  CreateCompanyResponse,
} from '../types/company.types';

export const companiesApi = {
  getStats: () =>
    api.get<CompanyStats>('/companies/stats').then((r) => r.data),

  create: (data: CreateCompanyFormData) =>
    api
      .post<CreateCompanyResponse>('/companies', {
        name: data.name,
        phone: data.phone || undefined,
        subscriptionStatus: data.subscriptionStatus,
        adminFullName: data.adminFullName || undefined,
        adminPhone: data.adminPhone,
        adminPassword: data.adminPassword || undefined,
      })
      .then((r) => r.data),

  updateStatus: (id: string, data: UpdateCompanyStatusFormData) =>
    api.patch<Company>(`/companies/${id}`, data).then((r) => r.data),
};
