import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { portfolioApi, type PortfolioInput, type PortfolioItem } from './portfolio.api';

const KEY = ['portfolio'] as const;

export function usePortfolio() {
  return useQuery({ queryKey: KEY, queryFn: portfolioApi.list });
}

export function usePortfolioServices() {
  return useQuery({
    queryKey: ['portfolio', 'services'],
    queryFn: portfolioApi.services,
    staleTime: 5 * 60_000,
  });
}

export function useSavePortfolioItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: PortfolioInput }) =>
      id ? portfolioApi.update(id, input) : portfolioApi.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeletePortfolioItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: portfolioApi.remove,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** Tartib darhol ekranda o'zgaradi, server keyin tasdiqlaydi. */
export function useReorderPortfolio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: portfolioApi.reorder,
    onMutate: (ids) => {
      const prev = qc.getQueryData<PortfolioItem[]>(KEY);
      if (prev) {
        const byId = new Map(prev.map((i) => [i.id, i]));
        qc.setQueryData(
          KEY,
          ids.map((id) => byId.get(id)).filter((i): i is PortfolioItem => Boolean(i)),
        );
      }
      return { prev };
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.prev) qc.setQueryData(KEY, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
