import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { usersApi, type UpdateUserPayload } from '../api/users.api';
import type { CreateUserFormData } from '../schemas/user.schema';

export function useOperatorOptions() {
  return useQuery({
    queryKey: ['follow-ups', 'operators'],
    queryFn: () =>
      api
        .get<{ id: string; fullName: string; role: string }[]>('/follow-ups/operators')
        .then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Rol chiplari sonlari — ro'yxat bilan BIR doira (qidiruv, hisob, to'lov
 * shakli, sana), rolsiz. Kalit `users.all` ostida: xodim qo'shilsa/o'chsa
 * sonlar ham yangilanadi.
 */
export function useUserRoleCounts(params: Record<string, unknown>) {
  const { role: _role, page: _page, limit: _limit, sortBy: _s, sortOrder: _o, ...scope } = params;
  return useQuery({
    queryKey: [...queryKeys.users.all, 'role-counts', scope] as const,
    queryFn: () =>
      api
        .get<Record<string, number>>('/users/role-counts', { params: scope })
        .then((r) => r.data),
    refetchInterval: 30_000,
  });
}

export function useUser(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.users.detail(id ?? ''),
    queryFn: () => usersApi.getById(id!),
    enabled: Boolean(id),
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateUserFormData) => usersApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      appToast.success('toast.users.created');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateUser(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateUserPayload) => usersApi.update(id, data),
    onSuccess: (_data, _variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      // Yangi parol / bloklash xodimni qurilmalaridan chiqaradi.
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
      if (id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.users.detail(id) });
      }
      appToast.success('toast.users.updated');
    },
    onError: appToast.fromError,
  });
}

export function useToggleUserActive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      usersApi.setActive(id, isActive),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      // Yangi parol / bloklash xodimni qurilmalaridan chiqaradi.
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.users.detail(variables.id),
      });
      appToast.success(
        variables.isActive ? 'toast.users.activated' : 'toast.users.blocked',
      );
    },
    onError: appToast.fromError,
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => usersApi.remove(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      queryClient.removeQueries({ queryKey: queryKeys.users.detail(id) });
      appToast.success('toast.users.deleted');
    },
    onError: appToast.fromError,
  });
}

/** Ish davrlari — asosiy maosh faqat shu kunlarda hisoblanadi. */
export function useEmployment(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.users.detail(id ?? ''), 'employment'],
    queryFn: () => usersApi.employment(id!),
    enabled: Boolean(id),
  });
}

/**
 * Ish davri o'zgarsa uch narsa eskiradi: xodim (bloklanishi mumkin),
 * ro'yxat va xodim HISOBI (oylik kunlari o'zgaradi).
 */
function useEmploymentMutation<T>(
  fn: (data: T) => Promise<unknown>,
  toastKey: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      // Ishdan bo'shatish qurilmalarni yopadi.
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
      queryClient.invalidateQueries({ queryKey: ['payroll'] });
      appToast.success(toastKey);
    },
    onError: appToast.fromError,
  });
}

export function useTerminateEmployment(id: string) {
  return useEmploymentMutation(
    (data: { endedOn: string; reason?: string }) => usersApi.terminate(id, data),
    'toast.users.terminated',
  );
}

export function useRehire(id: string) {
  return useEmploymentMutation(
    (data: { startedOn: string }) => usersApi.rehire(id, data),
    'toast.users.rehired',
  );
}

export function useUpdateEmploymentPeriod(id: string) {
  return useEmploymentMutation(
    ({
      periodId,
      ...data
    }: {
      periodId: string;
      startedOn?: string;
      endedOn?: string | null;
      endReason?: string | null;
    }) => usersApi.updatePeriod(id, periodId, data),
    'toast.users.employmentUpdated',
  );
}
