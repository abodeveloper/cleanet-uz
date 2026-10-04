import { api } from '@/api';
import type { CreateUserFormData, UpdateUserFormData } from '../schemas/user.schema';
import type { UserItem } from '../types/user.types';
import type { EmploymentInfo } from '../employment';

export type UpdateUserPayload = UpdateUserFormData & {
  /** Telefoniya o'chirilganida yuborilmaydi — mavjud ichki raqam o'chib ketmasin. */
  includeTelephonyExtension?: boolean;
};

export const usersApi = {
  getById: (id: string) =>
    api.get<UserItem>(`/users/${id}`).then((r) => r.data),

  create: (data: CreateUserFormData) =>
    api.post<UserItem>('/users', data).then((r) => r.data),

  update: (id: string, data: UpdateUserPayload) => {
    const payload: Record<string, unknown> = {
      fullName: data.fullName,
      phone: data.phone,
      role: data.role,
      isActive: data.isActive === 'true',
      // `monthlySalary` YUBORILMAYDI: maosh faqat tarif oynasi orqali
      // (`PayrollService.updateCompensationPlan`) o'zgaradi va maydon
      // `UpdateUserDto` da yo'q — yuborilsa server butun tahrirni 400 bilan
      // rad etardi («property monthlySalary should not exist»).
    };
    if (data.includeTelephonyExtension !== false) {
      // Bo'sh maydon — biriktirishni olib tashlash (null), bo'sh satr emas.
      payload.telephonyExtension = data.telephonyExtension.trim() || null;
    }
    if (data.password.trim()) {
      payload.password = data.password;
    }
    return api.patch<UserItem>(`/users/${id}`, payload).then((r) => r.data);
  },

  setActive: (id: string, isActive: boolean) =>
    api.patch<UserItem>(`/users/${id}`, { isActive }).then((r) => r.data),

  remove: (id: string) =>
    api.delete(`/users/${id}`).then((r) => r.data),

  employment: (id: string) =>
    api.get<EmploymentInfo>(`/users/${id}/employment`).then((r) => r.data),

  terminate: (id: string, data: { endedOn: string; reason?: string }) =>
    api
      .post<EmploymentInfo>(`/users/${id}/employment/terminate`, data)
      .then((r) => r.data),

  rehire: (id: string, data: { startedOn: string }) =>
    api
      .post<EmploymentInfo>(`/users/${id}/employment/rehire`, data)
      .then((r) => r.data),

  updatePeriod: (
    id: string,
    periodId: string,
    data: { startedOn?: string; endedOn?: string | null; endReason?: string | null },
  ) =>
    api
      .patch<EmploymentInfo>(`/users/${id}/employment/${periodId}`, data)
      .then((r) => r.data),
};
