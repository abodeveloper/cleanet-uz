import { api } from '@/lib/api';
import type {
  IntakeCheck,
  LabelCheck,
  ItemLabel,
  LabelChecklist,
  LabelProofStep,
  LabelScanMethod,
  LabelStage,
  OrderSummaryLabel,
} from './types';

export const itemLabelsApi = {
  checklist: (orderId: string) =>
    api.get<LabelChecklist>(`/orders/${orderId}/labels`).then((r) => r.data),
  print: (orderId: string) =>
    api
      .post<{ labels: ItemLabel[] }>(`/orders/${orderId}/labels/print`)
      .then((r) => r.data.labels),
  scan: (orderId: string, stage: LabelStage, code: string, method: LabelScanMethod) =>
    api
      .post<{ itemId: string; shortId: string }>(
        `/orders/${orderId}/labels/${stage}-scan`,
        { code, method },
      )
      .then((r) => r.data),
  intakeCheck: (orderId: string, code: string, method: LabelScanMethod) =>
    api
      .post<IntakeCheck>(`/orders/${orderId}/labels/intake-check`, { code, method })
      .then((r) => r.data),
  intakeMismatch: (orderId: string, code: string, method: LabelScanMethod) =>
    api
      .post(`/orders/${orderId}/labels/intake-mismatch`, { code, method })
      .then((r) => r.data),
  proofCheck: (
    orderId: string,
    input: { code: string; step: LabelProofStep; itemId?: string },
  ) =>
    api
      .post<LabelCheck>(`/orders/${orderId}/labels/proof-check`, input)
      .then((r) => r.data),
  proofUndo: (orderId: string, input: { itemId: string; step: LabelProofStep }) =>
    api.post(`/orders/${orderId}/labels/proof/undo`, input).then((r) => r.data),
  proof: (
    orderId: string,
    input: { code: string; method: LabelScanMethod; step: LabelProofStep; itemId?: string },
  ) =>
    api
      .post<{ itemId: string; shortId: string }>(`/orders/${orderId}/labels/proof`, input)
      .then((r) => r.data),
  skip: (orderId: string, reason: string) =>
    api.post(`/orders/${orderId}/labels/skip`, { reason }).then((r) => r.data),
  reissue: (itemId: string, reason?: string) =>
    api
      .post<{ labels: ItemLabel[] }>(`/orders/items/${itemId}/label/reissue`, { reason })
      .then((r) => r.data.labels),
  final: (itemId: string) =>
    api
      .post<{ labels: ItemLabel[] }>(`/orders/items/${itemId}/label/final`)
      .then((r) => r.data.labels),
  orderSummary: (orderId: string) =>
    api
      .get<OrderSummaryLabel>(`/orders/${orderId}/labels/order-summary`)
      .then((r) => r.data),
  lookup: (code: string, method: LabelScanMethod) =>
    api
      .post<{ itemId: string; orderId: string; shortId: string }>(
        '/orders/labels/lookup',
        { code, method },
      )
      .then((r) => r.data),
};
