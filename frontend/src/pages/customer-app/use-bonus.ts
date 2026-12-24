import { useQuery } from '@tanstack/react-query';
import { customerAppApi } from '@/modules/customer-app';

/** Bonus, sovg'a chegirmasi va shaxsiy promokodlar — bosh sahifa, «Bonus» ekrani va buyurtma formasida bitta so'rov. */
export function useBonusQuery() {
  return useQuery({ queryKey: ['customer-app', 'bonus'], queryFn: customerAppApi.bonus, staleTime: 60_000 });
}
