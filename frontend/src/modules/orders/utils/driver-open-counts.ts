import type { DriverPhaseStagesSummary } from '../types/order.types';

/** Haydovchi vazifasi: tayinlangan + yo‘lda (navbatdagi umumiy emas). */
export function getDriverPhaseOpenCounts(
  stages: DriverPhaseStagesSummary | undefined,
): { mine: number; total: number } {
  if (!stages) return { mine: 0, total: 0 };
  const mine = stages.assigned + stages.en_route;
  const total = stages.pool + stages.assigned + stages.en_route;
  return { mine, total };
}
