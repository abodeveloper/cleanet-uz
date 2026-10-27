/**
 * Talab va tushum PROGNOZI — Holt-Winters (additiv, haftalik mavsum,
 * so'ndirilgan trend). Sof funksiya, kutubxona va model yo'q.
 *
 * Nega shu usul: gilam yuvishda eng kuchli naqsh — hafta kuni (dushanba
 * ≠ yakshanba) va sekin trend (mavsum). Holt-Winters ikkalasini ham
 * oladi, kichik tarixda barqaror va natijasini tushuntirish oson. Trend
 * so'ndiriladi (φ): 30 kun oldinga chiziqni to'g'ri cho'zish kichik
 * biznesda doim haddan oshirib yuborardi.
 *
 * Bitta raqam emas, ORALIQ beriladi (80%): bir qadamli xatolarning
 * standart og'ishidan, ufq bo'yicha √H bilan kengayadi. Tarix kam bo'lsa
 * (`FORECAST_MIN_DAYS`) prognoz BERILMAYDI — taxmin raqam bo'lib
 * ko'rinsa, rahbar unga ishonib qolardi.
 */
export const SEASON = 7;
export const FORECAST_MIN_DAYS = 56;
const BETA = 0.05;
const PHI = 0.9;
/** 80% oraliq (normal taqsimot). */
const Z80 = 1.2816;
const ALPHAS = [0.1, 0.3, 0.5];
const GAMMAS = [0.1, 0.3];

type Fit = {
  level: number;
  trend: number;
  seasonal: number[];
  sse: number;
  n: number;
};

function fit(series: number[], alpha: number, gamma: number): Fit {
  const m = SEASON;
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const first = series.slice(0, m);
  const second = series.slice(m, 2 * m);
  let level = mean(first);
  let trend = (mean(second) - level) / m;
  const seasonal = first.map((v) => v - level);
  let sse = 0;
  let n = 0;
  for (let t = m; t < series.length; t += 1) {
    const s = seasonal[t % m];
    const predicted = level + PHI * trend + s;
    const err = series[t] - predicted;
    if (t >= 2 * m) {
      sse += err * err;
      n += 1;
    }
    const prevLevel = level;
    level = alpha * (series[t] - s) + (1 - alpha) * (level + PHI * trend);
    trend = BETA * (level - prevLevel) + (1 - BETA) * PHI * trend;
    seasonal[t % m] = gamma * (series[t] - level) + (1 - gamma) * s;
  }
  return { level, trend, seasonal, sse, n };
}

export type ForecastResult = {
  /** Keyingi kunlar bo'yicha nuqtali prognoz (0 dan kichik emas). */
  daily: number[];
  /** Ufq yig'indisi va 80% oraliq. */
  total: (horizon: number) => { value: number; low: number; high: number };
  /**
   * Bitta kunning 80% oralig'i (grafikdagi soya). Xatolar kun sayin
   * to'planmaydi, shuning uchun √H yo'q — faqat bir qadamli σ.
   */
  day: (index: number) => { value: number; low: number; high: number };
};

/**
 * `series` — tugagan kunlar (eskisidan yangisiga), oxirgisi kecha.
 * Tarix kam bo'lsa `null`.
 */
export function forecast(
  series: number[],
  horizon: number,
): ForecastResult | null {
  if (series.length < FORECAST_MIN_DAYS) return null;
  if (series.every((v) => v === 0)) return null;

  let best: Fit | null = null;
  for (const a of ALPHAS) {
    for (const g of GAMMAS) {
      const f = fit(series, a, g);
      if (!best || f.sse < best.sse) best = f;
    }
  }
  const model = best as Fit;
  const sigma = model.n > 1 ? Math.sqrt(model.sse / (model.n - 1)) : 0;
  const start = series.length;
  const daily: number[] = [];
  let damp = 0;
  for (let h = 1; h <= horizon; h += 1) {
    damp += PHI ** h;
    const v =
      model.level +
      damp * model.trend +
      model.seasonal[(start + h - 1) % SEASON];
    daily.push(Math.max(0, v));
  }
  return {
    daily,
    total: (h) => {
      const value = daily.slice(0, h).reduce((s, v) => s + v, 0);
      const spread = Z80 * sigma * Math.sqrt(h);
      return {
        value: Math.round(value),
        low: Math.max(0, Math.round(value - spread)),
        high: Math.round(value + spread),
      };
    },
    day: (i) => {
      const value = daily[i] ?? 0;
      const spread = Z80 * sigma;
      return {
        value: Math.round(value),
        low: Math.max(0, Math.round(value - spread)),
        high: Math.round(value + spread),
      };
    },
  };
}
