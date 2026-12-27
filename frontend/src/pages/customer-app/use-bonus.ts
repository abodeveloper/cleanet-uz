import { useQuery, type QueryClient } from '@tanstack/react-query';
import { customerAppApi } from '@/modules/customer-app';

/** Yangi tushgan sovg'a xabari serverda yozilib ulgurishi uchun. */
const NOTICE_DELAY = 1_500;

/**
 * Ro'yxatdan o'tgani uchun bonus SHU so'rovda tushadi, xabari esa undan keyin
 * yoziladi — qo'ng'iroqcha soni o'sha paytda yuklab bo'lingan va 30 soniya eski
 * turardi. Hozirgina tushgan bo'lsa son va buyurtma summasi qayta so'raladi.
 */
async function loadBonus(client: QueryClient) {
  const data = await customerAppApi.bonus();
  const fresh =
    data.program !== null && data.history.some((h) => h.kind === 'kabinet' && Date.now() - Date.parse(h.createdAt) < 60_000);
  if (fresh) {
    setTimeout(() => {
      void client.invalidateQueries({ queryKey: ['customer-app', 'overview'] });
      void client.invalidateQueries({ queryKey: ['customer-app', 'messages'] });
    }, NOTICE_DELAY);
  }
  return data;
}

/** Bonus, sovg'a chegirmasi va shaxsiy promokodlar — bosh sahifa, «Bonus» ekrani va buyurtma formasida bitta so'rov. */
export function useBonusQuery() {
  return useQuery({ queryKey: ['customer-app', 'bonus'], queryFn: ({ client }) => loadBonus(client), staleTime: 60_000 });
}
