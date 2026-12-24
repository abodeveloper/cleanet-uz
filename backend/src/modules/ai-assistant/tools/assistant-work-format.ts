/**
 * Xodim ish statistikasi matni — «mening ishim» (`my_work_stats`) va
 * rahbar so'ragan xodim (`staff_detail`) BITTA ko'rinishda, manba ham bitta
 * (`ReportsService.getWorkforceDetail` — «Ish statistikasi» sahifasi).
 */
import { formatSom } from '../../../common/utils/money.util';
import type { ReportsService } from '../../reports/reports.service';

type WorkerDetail = Awaited<ReturnType<ReportsService['getWorkforceDetail']>>;

export function formatWorkerStats(
  w: WorkerDetail,
  period: string,
  opts: { title?: string; showPay?: boolean } = {},
): string {
  const lines = [
    `${opts.title ?? 'Savol bergan xodimning ish statistikasi'} (davr: ${period}):`,
    `- Bajarilgan ish (KPI): ${w.workCount}`,
    `- Faol kunlar: ${w.activeDays}`,
    `- Kuniga o‘rtacha: ${w.avgPerDay}`,
    opts.showPay === false
      ? ''
      : `- Hisoblangan haq: ${formatSom(Number(w.earned))}`,
    `- Rewash foizi: ${w.rewashRate}% (${w.returnedCount} qaytarilgan)`,
  ].filter(Boolean);

  if (w.pickupCount > 0 || w.deliveryCount > 0) {
    lines.push(
      `- Reyslar: olib kelish ${w.pickupCount}, yetkazish ${w.deliveryCount}`,
    );
  }

  const score = w.scorecard as { onTimeRate?: string | null } | undefined;
  if (score?.onTimeRate != null) {
    lines.push(`- O‘z vaqtida yetkazish: ${score.onTimeRate}%`);
  }

  return lines.join('\n');
}
