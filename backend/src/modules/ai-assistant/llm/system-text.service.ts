import { Injectable, Logger } from '@nestjs/common';
import { CompanyAiSettingsService } from '../company-ai/company-ai-settings.service';
import { AiUsageService } from './ai-usage.service';
import { LlmClient } from './llm.client';
import { llmFailureReason } from './llm-errors';

/**
 * Xodim so'ramagan, tizimning o'zi yozadigan AI matni (haftalik xulosa, sex
 * xulosasi). Hamma chegara shu yerda: korxonada AI o'chiq, oylik hisob tugagan,
 * model yiqilgan yoki javob tekshiruvdan o'tmagan — `null`, chaqiruvchi o'z
 * shablonini ko'rsatadi. Puli korxona hisobiga yoziladi (`recordSystem`), savol
 * chegarasiga kirmaydi.
 */
@Injectable()
export class SystemTextService {
  private readonly logger = new Logger(SystemTextService.name);

  constructor(
    private readonly companyAi: CompanyAiSettingsService,
    private readonly llm: LlmClient,
    private readonly usage: AiUsageService,
  ) {}

  async write(
    companyId: string,
    input: {
      /** Jurnalda qaysi matn ekani. */
      label: string;
      systemInstruction: string;
      userText: string;
      /** Raqam va ismlar asoslimi: model o'ylab topgan matn ko'rsatilmaydi. */
      accept: (text: string) => boolean;
    },
  ): Promise<string | null> {
    let config;
    try {
      config = await this.companyAi.resolveLlmConfig(companyId);
    } catch {
      return null;
    }
    if (!config) return null;
    // Oylik AI hisobi tugagan — shablon (hisob xodimlarni to‘xtatgan, tizim
    // undan ortiq sarflamasin).
    if (await this.usage.budgetExhausted(companyId).catch(() => false)) {
      return null;
    }
    try {
      const result = await this.llm.generateText({
        llm: config,
        systemInstruction: input.systemInstruction,
        userText: input.userText,
        maxOutputTokens: 4096,
      });
      await this.usage.recordSystem(
        companyId,
        result.model,
        result.usage,
        config.keySource,
      );
      const text = result.text.trim();
      if (input.accept(text)) return text;
      this.logger.warn(
        `${input.label}: LLM javobi ma'lumotga asoslanmagan — shablon`,
      );
      return null;
    } catch (err) {
      this.logger.warn(`${input.label}: LLM xato — shablon: ${String(err)}`);
      // O'z kaliti rad etilgan bo'lsa — rahbar bilsin (matn baribir shablon).
      const reason = llmFailureReason(err);
      if (config.keySource === 'own' && reason && reason !== 'other') {
        await this.usage.notifyOwnKeyFailure(companyId, reason);
      }
      return null;
    }
  }
}
