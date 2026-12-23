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

/** Shundan kichik o'zgarish neytral ko'rsatiladi. */
const NOISE_PCT = 5;
const NOISE_POINTS = 2;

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
  // Kichik tebranish — yaxshi ham, yomon ham emas: «−3%» qizil bo'lib turganda
  // rahbar bo'lmagan muammoni qidirardi (2026-12-23).
  if (Math.abs(pct) < (kind === 'points' ? NOISE_POINTS : NOISE_PCT)) return { pct, good: null };
  return { pct, good: pct > 0 === higherIsBetter };
}

/** Ochiq muammo necha kundan beri bor (biznes kuni emas, sutka). */
export function findingAgeDays(firstSeenAt: string, now = new Date()): number {
  return Math.max(
    0,
    Math.floor((now.getTime() - new Date(firstSeenAt).getTime()) / 86_400_000),
  );
}
