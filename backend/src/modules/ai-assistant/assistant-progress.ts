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

/**
 * Javob MATNI tayyor bo'lishini kutmay (`delta`) — chat oynasi uni
 * yozilayotgandek chizadi. `reset`: yozilgan bo'laklar bekor (model yarim
 * yo'lda yiqilib, keyingisi qaytadan yozyapti). Asosiy natija baribir
 * oxirgi `result` — ekran unga almashtiriladi.
 */
export type AssistantAnswerStream = {
  onText: (delta: string) => void;
  onReset: () => void;
  /**
   * Vizual blok yozib bo'lindi va TEKSHIRILDI (`null` — ko'rsatadigan narsa
   * qolmadi). Ekran uni o'z joyiga chizib, keyin matnni davom ettiradi.
   */
  onUi?: (ui: string | null) => void;
};

/** Oqim yo'q (oddiy `POST /ask`) — bosqichlar hech qayerga ketmaydi. */
export const NO_PROGRESS: AssistantProgress = () => undefined;
