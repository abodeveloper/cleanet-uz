import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { ordersApi } from '../api/orders.api';
import type { DriverTask } from '../types/order.types';
import { useTasksSummary } from './useOrders';

/**
 * Haydovchi HOZIR qaysi mijozda — yo'lga chiqqan yoki mijoz oldida turgan
 * buyurtma (bir vaqtda bitta, `activeStop`). «Bugungi reys» uni ATAYLAB
 * chiqarib tashlaydi (reys u tugagan joydan hisoblanadi), shuning uchun
 * ekranda alohida «Hozir» bloki shu hookdan chiziladi — aks holda haydovchi
 * reysda faqat «Keyingi» ni ko'rib, hozirgi ishini boshqa tabdan izlardi.
 * Web va mobil BITTA manba.
 */
export function useActiveDriverStop(): { task: DriverTask; phase: 'pickup' | 'delivery' } | null {
  const active = useTasksSummary().data?.activeStop ?? null;
  const params = { phase: active?.leg ?? 'pickup', stage: 'en_route', limit: 100 };
  const list = useQuery({
    queryKey: queryKeys.orders.myTasks(params),
    queryFn: () => ordersApi.getMyDriverTasks(params),
    enabled: Boolean(active),
  });
  if (!active) return null;
  const task = list.data?.data.find((t) => t.id === active.orderId);
  return task ? { task, phase: active.leg } : null;
}
