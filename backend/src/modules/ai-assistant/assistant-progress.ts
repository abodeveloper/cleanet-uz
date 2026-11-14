/**
 * Savolga javob tayyorlash BOSQICHLARI — chat oynasida «nima qilyapman»
 * yozuvi shulardan. Faqat server HAQIQATAN bajarayotgan qadam yuboriladi
 * (taymer bilan almashadigan soxta yozuv yo'q): reja, ma'lumot olish,
 * chuqurlashtirish, amal tekshiruvi, javob yozish.
 *
 * Tool NOMI yuboriladi, matn emas — yozuvni mijoz o'z tilida tanlaydi
 * (`frontend/src/modules/ai-assistant/ask-stages.ts`).
 */
export type AssistantStage =
  | { stage: 'understanding' }
  | { stage: 'data'; tools: string[] }
  | { stage: 'drilldown'; tools: string[] }
  | { stage: 'action' }
  | { stage: 'writing'; analysis: boolean };

export type AssistantProgress = (stage: AssistantStage) => void;

/** Oqim yo'q (oddiy `POST /ask`) — bosqichlar hech qayerga ketmaydi. */
export const NO_PROGRESS: AssistantProgress = () => undefined;
