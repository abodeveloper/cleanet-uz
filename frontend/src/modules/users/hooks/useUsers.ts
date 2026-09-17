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
