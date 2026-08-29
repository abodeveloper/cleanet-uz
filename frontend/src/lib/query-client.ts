import { QueryClient } from '@tanstack/react-query';

/**
 * Ilova bo'ylab yagona so'rov keshi. Provider'dan alohida turadi — uni
 * komponent bo'lmagan joylar (axios interceptor, auth store) ham import
 * qiladi, komponent faylidan import qilish Fast Refresh'ni buzardi.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});
