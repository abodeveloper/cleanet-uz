import { api } from '@/api';
import type { CreateUserFormData, UpdateUserFormData } from '../schemas/user.schema';
import type { UserItem } from '../types/user.types';

export const usersApi = {
  create: (data: CreateUserFormData) =>
    api.post<UserItem>('/users', data).then((r) => r.data),

  update: (id: string, data: UpdateUserFormData) => {
    const payload: Record<string, unknown> = {
      fullName: data.fullName,
      phone: data.phone,
      role: data.role,
      isActive: data.isActive === 'true',
      monthlySalary: data.monthlySalary === '' ? 0 : Number(data.monthlySalary),
      // Bo'sh maydon — biriktirishni olib tashlash (null), bo'sh satr emas.
      telephonyExtension: data.telephonyExtension.trim() || null,
    };
    if (data.password.trim()) {
      payload.password = data.password;
    }
    return api.patch<UserItem>(`/users/${id}`, payload).then((r) => r.data);
  },

  setActive: (id: string, isActive: boolean) =>
    api.patch<UserItem>(`/users/${id}`, { isActive }).then((r) => r.data),

  remove: (id: string) =>
    api.delete(`/users/${id}`).then((r) => r.data),
};
