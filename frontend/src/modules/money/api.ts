import { api } from '@/api';
import type { CreateMoneyTransferInput, MoneyPlace, MoneyTransfer, SaveCardInput } from './types';

export const moneyApi = {
  places: () =>
    api.get<{ places: MoneyPlace[] }>('/money/places').then((r) => r.data.places),
  transfers: (scope: 'pending' | 'history') =>
    api
      .get<MoneyTransfer[]>('/money/transfers', { params: { scope } })
      .then((r) => r.data),
  create: (input: CreateMoneyTransferInput) =>
    api.post<MoneyTransfer>('/money/transfers', input).then((r) => r.data),
  confirm: (id: string) =>
    api.post<MoneyTransfer>(`/money/transfers/${id}/confirm`).then((r) => r.data),
  reject: (id: string, note?: string) =>
    api
      .post<MoneyTransfer>(`/money/transfers/${id}/reject`, { note })
      .then((r) => r.data),
  activeCards: () =>
    api
      .get<{ id: string; name: string | null; userName: string | null }[]>('/money/cards')
      .then((r) => r.data),
  createCard: (input: SaveCardInput) => api.post('/money/cards', input).then((r) => r.data),
  updateCard: (id: string, input: SaveCardInput) =>
    api.patch(`/money/cards/${id}`, input).then((r) => r.data),
  settleClick: (input: { received: number; fee?: number; note?: string }) =>
    api.post('/money/click-settlement', input).then((r) => r.data),
  setOpening: (v: { id: string; amount: number }) =>
    api.put(`/money/places/${v.id}/opening`, { amount: v.amount }).then((r) => r.data),
  cancel: (id: string) =>
    api.post<MoneyTransfer>(`/money/transfers/${id}/cancel`).then((r) => r.data),
};
