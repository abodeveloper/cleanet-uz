import { cn } from "@/lib/utils";

/**
 * Tasdiqlangan kategorik palitra (dataviz skill). Slotlar qat'iy tartibda.
 * Tema (light/dark) Tailwind `dark:` orqali CSS o'zgaruvchilarida almashadi.
 */
export const CHART_PALETTE = cn(
  "[--c1:#2a78d6] [--c2:#1baf7a] [--c3:#eda100] [--c4:#008300]",
  "[--c5:#4a3aa7] [--c6:#e34948] [--c7:#e87ba4] [--c8:#eb6834]",
  "[--chart-grid:#eae8e4] [--chart-axis:#8a8782] [--chart-ink:#1c1917]",
  "dark:[--c1:#3987e5] dark:[--c2:#199e70] dark:[--c3:#c98500] dark:[--c4:#22a922]",
  "dark:[--c5:#9085e9] dark:[--c6:#e66767] dark:[--c7:#d55181] dark:[--c8:#d95926]",
  "dark:[--chart-grid:#2a2724] dark:[--chart-axis:#7d7a74] dark:[--chart-ink:#fafaf9]",
);

export const SERIES = [
  "var(--c1)",
  "var(--c2)",
  "var(--c3)",
  "var(--c4)",
  "var(--c5)",
  "var(--c6)",
  "var(--c7)",
  "var(--c8)",
];

/** SVG stroke/fill uchun (CSS var Recharts Line'da ishonchsiz). */
export const SERIES_HEX = [
  "#2a78d6",
  "#1baf7a",
  "#eda100",
  "#008300",
  "#4a3aa7",
  "#e34948",
  "#e87ba4",
  "#eb6834",
];
