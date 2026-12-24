import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { articlesApi, type ArticleInput } from './articles.api';

const KEY = ['articles'] as const;

export function useArticles() {
  return useQuery({ queryKey: KEY, queryFn: articlesApi.list });
}

export function useArticle(id: string | null) {
  return useQuery({ queryKey: [...KEY, id], queryFn: () => articlesApi.get(id!), enabled: !!id });
}

export function useSaveArticle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: ArticleInput }) =>
      id ? articlesApi.update(id, input) : articlesApi.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRemoveArticle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: articlesApi.remove,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY, exact: true }),
  });
}

export function useArticleAiDraft() {
  return useMutation({ mutationFn: articlesApi.aiDraft });
}
