/**
 * Provayderning O'Z tool chaqiruvi (Claude tool use, Gemini function
 * calling, OpenAI-uslubidagi `tools`) uchun provayderdan MUSTAQIL shartnoma.
 * Yordamchi loop'i faqat shu turlarni biladi; har provayder o'z xabar
 * tarixini (Gemini thought signature'lari, Claude thinking bloklari)
 * sessiya ICHIDA saqlaydi va o'zgartirmay qaytaradi.
 */
import type { LlmUsage } from './llm.types';

/** JSON Schema (kichik harfli `type`) — uchala provayder shuni qabul qiladi. */
export type LlmJsonSchema = {
  type: 'object';
  properties: Record<string, Record<string, unknown>>;
  required?: string[];
};

export type LlmToolSpec = {
  name: string;
  description: string;
  /** Bo'sh `properties` — tool parametrsiz. */
  parameters: LlmJsonSchema;
};

/** Model chaqirgan tool — `args` ISHONCHSIZ, chaqiruvchi tekshiradi. */
export type LlmToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
};

/** Tool natijasi modelga qaytadi — har chaqiruvga bittadan, o'sha tartibda. */
export type LlmToolReply = {
  id: string;
  name: string;
  content: string;
  isError?: boolean;
};

export type LlmToolTurn = {
  /** Shu qadamdagi matn (tool chaqirilgan bo'lsa — odatda bo'sh). */
  text: string;
  calls: LlmToolCall[];
  model: string;
  usage: LlmUsage | null;
};

export type LlmToolStepOptions = {
  /** `false` — tool chaqirib bo'lmaydi, model bor narsa bilan javob yozadi. */
  tools: boolean;
  /**
   * Shu qadamda model tool chaqirishi SHART (ma'lumot savoli). DeepSeek
   * ma'lumot olmay raqam to'qigan (2026-11-15 eval: tushum, mashina yo'li) —
   * promptdagi qoida yetmadi. Claude'da qo'llanmaydi (fikrlash rejimida
   * `tool_choice: any` taqiqlangan, u qoidaga o'zi amal qiladi).
   */
  requireTool?: boolean;
  onText?: (delta: string) => void;
};

/**
 * Bitta savol davomidagi suhbat. `step(null)` — birinchi qadam, keyingilari
 * oldingi chaqiruvlar natijasi bilan.
 */
export interface LlmToolSession {
  step(
    replies: LlmToolReply[] | null,
    opts: LlmToolStepOptions,
  ): Promise<LlmToolTurn>;
}
