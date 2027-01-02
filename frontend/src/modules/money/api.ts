import { api } from '@/api';
import type {
  CashShiftList,
  CreateMoneyTransferInput,
  CreateOwnerMovementInput,
  MoneyPlace,
  MoneyTransfer,
  OwnerMovement,
  OwnerSummary,
  PlaceStatement,
  PlaceStatementPeriod,
  SaveCardInput,
} from './types';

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
  reject: (id: string, note: string) =>
    api
      .post<MoneyTransfer>(`/money/transfers/${id}/reject`, { note })
      .then((r) => r.data),
  activeCards: () =>
    api
      .get<{ id: string; name: string | null; userName: string | null }[]>('/money/cards')
      .then((r) => r.data),
  createCard: (input: SaveCardInput, kind: 'card' | 'cash_drawer' = 'card') =>
    api.post(kind === 'card' ? '/money/cards' : '/money/drawers', input).then((r) => r.data),
  updateCard: (id: string, input: SaveCardInput, kind: 'card' | 'cash_drawer' = 'card') =>
    api.patch(`/money/${kind === 'card' ? 'cards' : 'drawers'}/${id}`, input).then((r) => r.data),
  settleClick: (input: { kind?: 'click' | 'rahmat'; received: number; fee?: number; note?: string }) =>
    api.post('/money/click-settlement', input).then((r) => r.data),
  shifts: (placeId: string) =>
    api.get<CashShiftList>('/money/shifts', { params: { placeId } }).then((r) => r.data),
  countShift: (v: { placeId: string; countedCash: number; note?: string }) =>
    api.post<CashShiftList>('/money/shifts', v).then((r) => r.data),
  acceptShift: (id: string) =>
    api.post<CashShiftList>(`/money/shifts/${id}/accept`).then((r) => r.data),
  rejectShift: (v: { id: string; note: string }) =>
    api.post<CashShiftList>(`/money/shifts/${v.id}/reject`, { note: v.note }).then((r) => r.data),
  cancelShift: (id: string) =>
    api.post<CashShiftList>(`/money/shifts/${id}/cancel`).then((r) => r.data),
  answerMoveHint: (v: { id: string; inDrawer: boolean }) =>
    api.post(`/money/places/${v.id}/move-hint`, { inDrawer: v.inDrawer }).then((r) => r.data),
  setOpening: (v: { id: string; amount: number }) =>
    api.put(`/money/places/${v.id}/opening`, { amount: v.amount }).then((r) => r.data),
  ownerMovements: () => api.get<OwnerMovement[]>('/money/owner').then((r) => r.data),
  createOwnerMovement: (input: CreateOwnerMovementInput) =>
    api.post<OwnerMovement[]>('/money/owner', input).then((r) => r.data),
  cancelOwnerMovement: (v: { id: string; reason: string }) =>
    api.post<OwnerMovement[]>(`/money/owner/${v.id}/cancel`, { reason: v.reason }).then((r) => r.data),
  ownerSummary: () => api.get<OwnerSummary>('/money/owner/summary').then((r) => r.data),
  setOwnerReserve: (amount: number) =>
    api.put<OwnerSummary>('/money/owner/reserve', { amount }).then((r) => r.data),
  /** `range` — davr kaliti yoki bitta biznes kuni (`YYYY-MM-DD`). */
  placeStatement: (id: string, range: PlaceStatementPeriod | { date: string }) =>
    api
      .get<PlaceStatement>(`/reports/finance/places/${id}/statement`, {
        params:
          typeof range === 'string'
            ? { period: range }
            : { period: 'custom', dateFrom: range.date, dateTo: range.date },
      })
      .then((r) => r.data),
  addBank: () => api.post('/money/bank').then((r) => r.data),
  cancel: (id: string) =>
    api.post<MoneyTransfer>(`/money/transfers/${id}/cancel`).then((r) => r.data),
};
