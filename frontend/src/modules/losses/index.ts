export type {
  LossCase,
  LossCaseCompensation,
  LossCaseDetail,
  LossCaseHistoryEntry,
  LossCaseItemContext,
  LossCaseKind,
  LossCaseOutcome,
  LossCasePenalty,
  LossCaseStatus,
  LossCounts,
  LossStaffOption,
  LossListParams,
  LossListResponse,
  LossListSection,
  LossResolveOutcome,
  ReopenLossCaseInput,
  ResolveLossCaseInput,
} from './types/losses.types';
export { lossesApi } from './api/losses.api';
export {
  useLossCase,
  useLossCases,
  useLossCounts,
  useLossStaffOptions,
  useMarkLossItemFound,
  useReopenLossCase,
  useResolveLossCase,
} from './hooks/useLosses';
export {
  lastHandledAction,
  lastHandledActionKey,
} from './utils/last-handled';
export type { LastHandledAction } from './utils/last-handled';
export { usefulLossReason } from './utils/useful-reason';
export { foundConfirmWarnings, foundConfirmDescription } from './utils/found-confirm';
