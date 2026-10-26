import type { InsightFinding } from './types';

/**
 * «Tahlil» sahifasining XULOSASI — sof funksiyalar (web va mobil).
 * Ekran avval so'z bilan aytadi, raqamlar uning isboti.
 */
export type InsightsVerdict =
  | { tone: 'ok'; key: 'insights.verdict.ok' }
  | {
      tone: 'critical' | 'warning';
      key: 'insights.verdict.problems';
      critical: number;
      warning: number;
    };

/** Ma'lumot (`info`) muammo sanalmaydi — u faqat kuzatish uchun. */
export function insightsVerdict(findings: InsightFinding[]): InsightsVerdict {
  const critical = findings.filter((f) => f.severity === 'critical').length;
  const warning = findings.filter((f) => f.severity === 'warning').length;
  if (critical + warning === 0) return { tone: 'ok', key: 'insights.verdict.ok' };
  return {
    tone: critical > 0 ? 'critical' : 'warning',
    key: 'insights.verdict.problems',
    critical,
    warning,
  };
}

export type MetricChange = {
  /** O'zgarish, %; o'tgan davr nol yoki noma'lum — `null`. */
  pct: number | null;
  /** `true` — yaxshi tomonga, `false` — yomon, `null` — o'zgarmagan. */
  good: boolean | null;
};

/**
 * O'tgan davrga nisbatan o'zgarish. Foizdagi ko'rsatkich (vaqtida %,
 * qayta yuvish %) uchun nisbiy foiz emas, PUNKT farqi — «5% → 6%»
 * «+20%» emas, «+1 p.».
 */
export function metricChange(
  cur: number | null,
  prev: number | null,
  higherIsBetter: boolean,
  kind: 'relative' | 'points' = 'relative',
): MetricChange {
  if (cur == null || prev == null) return { pct: null, good: null };
  let pct: number;
  if (kind === 'points') {
    pct = Math.round((cur - prev) * 10) / 10;
  } else {
    if (prev === 0) return { pct: null, good: null };
    pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
  }
  if (pct === 0) return { pct: 0, good: null };
  return { pct, good: pct > 0 === higherIsBetter };
}

/** Ochiq muammo necha kundan beri bor (biznes kuni emas, sutka). */
export function findingAgeDays(firstSeenAt: string, now = new Date()): number {
  return Math.max(
    0,
    Math.floor((now.getTime() - new Date(firstSeenAt).getTime()) / 86_400_000),
  );
}
