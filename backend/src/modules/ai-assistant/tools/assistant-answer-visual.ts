/**
 * Javobning VIZUALI (OpenUI bloki) — bitta qaror, ikki joyda ishlatiladi:
 * oqimda (blok yopilishi bilan `ui` hodisasi) va yakuniy `result` da.
 * Ikkalasi bir funksiyadan chiqmasa, ekranda chizilgan blok javob tugaganda
 * boshqasiga almashib, matn sakrardi (2026-12-23). Sof.
 */
import type { AssistantAnswerStream } from '../assistant-progress';
import {
  pickServerCharts,
  requestedChartKind,
  type AssistantChart,
} from './assistant-charts';
import { checkRichUi, mergeServerCharts } from './assistant-rich-ui';

const KIND_RE = {
  pie: /(PieChart|RadialChart|SingleStackedBarChart)\(/,
  bar: /(BarChart|HorizontalBarChart)\(/,
  line: /(LineChart|AreaChart)\(/,
};

export type AnswerVisual = {
  /** Tekshirilgan blok; ko'rsatadigan narsa qolmasa `null`. */
  ui: string | null;
  /** Tekshiruvdan o'tmagan elementlar (jurnal uchun). */
  dropped: string[];
};

export function answerVisual(p: {
  /** Model yozgan blok (```openui ichi) yoki `null`. */
  block: string | null;
  message: string;
  /** Raqamlar shu matnda bo'lishi shart: savol, tool natijalari, bilim bazasi. */
  facts: string;
  /** Tool natijalaridagi grafiklar. */
  charts: AssistantChart[];
  /** Xodim grafik so'raganmi (`CHART_QUESTION`). */
  chartAsked: boolean;
}): AnswerVisual {
  const check = p.block ? checkRichUi(p.block, p.facts) : null;
  // Model so'ralgan TURdagi grafikni chizmagan bo'lsa (doiraviy o'rniga
  // ustunli) — serverning shu turdagi grafigi qo'shiladi.
  const wantKind = requestedChartKind(p.message);
  const modelHasWanted = wantKind
    ? KIND_RE[wantKind].test(check?.ui ?? '')
    : !!check?.hasChart;
  // Server grafigi faqat grafik SO'RALGANDA yoki modelning blogi umuman
  // qolmaganda qo'shiladi: «nega qayta yuvish ko'paydi?» javobiga kunlik
  // buyurtmalar grafigi yopishib, chalg'itardi.
  const skipServer = modelHasWanted || (!!check?.ui && !p.chartAsked);
  return {
    ui: mergeServerCharts(
      check?.ui ?? null,
      skipServer ? [] : pickServerCharts(p.charts, p.message),
    ),
    dropped: check?.dropped ?? [],
  };
}

/** Oqimda YOPILGAN blok ichi; hali yozilayotgan yoki yo'q bo'lsa `null`. */
export function closedRichUiBlock(text: string): string | null {
  return /```\s*openui[^\n]*\n([\s\S]*?)```/i.exec(text)?.[1] ?? null;
}

/**
 * Oqimni kuzatib, blok yopilishi bilan tekshirilgan vizualni BIR MARTA
 * yuboradi — ekran uni matn oxirini kutmay o'z joyiga chizadi. `reset` da
 * hisob boshidan: qaytadan yozilgan javobning o'z blogi bo'ladi.
 *
 * Tekshiruv yiqilsa oqim to'xtamaydi — blok yakuniy `result` bilan keladi.
 */
export function streamWithVisual(
  stream: AssistantAnswerStream,
  visualOf: (block: string) => string | null,
): AssistantAnswerStream {
  let text = '';
  let sent = false;
  return {
    onText: (delta) => {
      stream.onText(delta);
      if (sent) return;
      text += delta;
      const block = closedRichUiBlock(text);
      if (block === null) return;
      sent = true;
      let ui: string | null;
      try {
        ui = visualOf(block);
      } catch {
        return;
      }
      stream.onUi?.(ui);
    },
    onReset: () => {
      text = '';
      sent = false;
      stream.onReset();
    },
  };
}
