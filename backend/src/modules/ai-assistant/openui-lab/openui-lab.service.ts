import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { CompanyAiSettingsService } from '../company-ai/company-ai-settings.service';
import { AiUsageService } from '../llm/ai-usage.service';
import { LlmClient } from '../llm/llm.client';
import { currentLlmUsage, withLlmMeter } from '../llm/llm-meter';
import {
  buildOpenUiLang,
  OPENUI_LAB_JSON_PROMPT,
  OPENUI_LAB_JSON_SCHEMA,
  type OpenUiLabPayload,
} from './openui-lab-build';

export type OpenUiLabStream = {
  onText: (delta: string) => void;
  onReset: () => void;
};

/**
 * OpenUI sinov — asosiy AI chatdan ALOHIDA.
 * Model faqat JSON ma'lumot beradi; OpenUI Lang ni SERVER yig'adi
 * (KPI doim Card — promptga itoat qilmasa ham).
 */
@Injectable()
export class OpenUiLabService {
  constructor(
    private readonly companyAi: CompanyAiSettingsService,
    private readonly llm: LlmClient,
    private readonly usage: AiUsageService,
  ) {}

  ask(question: string, user: AuthUser, stream?: OpenUiLabStream) {
    return withLlmMeter(() => this.run(question, user, stream));
  }

  private async run(
    question: string,
    user: AuthUser,
    stream?: OpenUiLabStream,
  ) {
    const started = Date.now();
    const config = await this.companyAi.resolveLlmConfig(user.companyId);
    if (!config) {
      throw new ServiceUnavailableException(
        'AI sozlanmagan. Super admin AI kalitini kiritsin.',
      );
    }

    await this.usage.assertWithinLimits(user);

    try {
      const q = question.trim().slice(0, 1800);
      const result = await this.llm.generateJson({
        llm: config,
        systemInstruction: OPENUI_LAB_JSON_PROMPT,
        userText: q,
        responseSchema: OPENUI_LAB_JSON_SCHEMA,
        maxOutputTokens: 4096,
        lowThinking: true,
        timeoutMs: 60_000,
      });

      const payload = (result.data ?? {}) as OpenUiLabPayload;
      const openui = buildOpenUiLang(payload);

      // Frontend oqim kutadi — tayyor OpenUI Lang ni bo'laklab yuboramiz.
      if (stream) {
        stream.onReset();
        const chunk = 120;
        for (let i = 0; i < openui.length; i += chunk) {
          stream.onText(openui.slice(i, i + chunk));
        }
      }

      const costUsd = await this.usage.record(
        user,
        result.model,
        currentLlmUsage() ?? result.usage,
        config.keySource,
      );

      return {
        openui,
        provider: result.provider,
        model: result.model,
        usage: currentLlmUsage() ?? result.usage,
        costUsd,
        durationMs: Date.now() - started,
      };
    } catch (err) {
      await this.usage
        .recordSide(
          user,
          'chat',
          config.model,
          currentLlmUsage(),
          config.keySource,
        )
        .catch(() => undefined);
      throw err;
    }
  }
}
