import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { usersApi } from '../api/users.api';
import type { CreateUserFormData, UpdateUserFormData } from '../schemas/user.schema';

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
    mutationFn: (data: UpdateUserFormData) => usersApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      appToast.success('toast.users.deleted');
    },
    onError: appToast.fromError,
  });
}
