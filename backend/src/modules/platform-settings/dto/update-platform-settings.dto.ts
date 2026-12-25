import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  LLM_PROVIDERS,
  type LlmProvider,
} from '../../ai-assistant/llm/llm.types';
import type { AiTaskChoice } from '../../ai-assistant/llm/ai-tasks';

/** Ish tanlovi: LLM + Azure Speech yoki o'chiq. Ish qila olishi servisda. */
const AI_TASK_CHOICES = [...LLM_PROVIDERS, 'azure', 'off'] as const;

export class UpdatePlatformSettingsDto {
  // ===== Obuna qoidalari =====

  @ApiPropertyOptional({
    description: 'Yangi korxonaga beriladigan sinov muddati (kun)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  subscriptionTrialDays?: number;

  @ApiPropertyOptional({
    description: 'Tugashiga necha kun qolganda ogohlantirish',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  subscriptionWarnDays?: number;

  @ApiPropertyOptional({
    description: 'Muddat tugagach imtiyozli muhlat (kun)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(90)
  subscriptionGraceDays?: number;

  @ApiPropertyOptional({
    description:
      "Muddati tugagan korxona necha kundan keyin avtomatik arxivlanadi (0 = o'chirilgan)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  autoArchiveDays?: number;

  @ApiPropertyOptional({
    description: "Arxivda shuncha kundan keyin «tozalashga tayyor» bo'ladi",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3650)
  purgeAfterDays?: number;

  @ApiPropertyOptional({
    description:
      'Platforma jurnali necha kun saqlanadi (0 = cheksiz). Mijozning audit sozlamasidan alohida',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  platformAuditRetentionDays?: number;

  @ApiPropertyOptional({
    description: 'AI savollar jurnali necha kun saqlanadi (0 = cheksiz)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  aiAssistantLogRetentionDays?: number;

  @ApiPropertyOptional({
    description: 'Yangi ochilgan korxonada AI yoqiq turadimi',
  })
  @IsOptional()
  @IsBoolean()
  aiEnabledForNew?: boolean;

  @ApiPropertyOptional({
    description: 'Bitta xodimning kunlik AI savol chegarasi (0 = cheklanmagan)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  aiDailyUserLimit?: number;

  @ApiPropertyOptional({
    description: 'Korxona bo‘yicha oylik AI chegarasi, $ (0 = cheklanmagan)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  aiMonthlyCompanyUsd?: number;

  @ApiPropertyOptional({
    description: '1 mln kirish tokeni narxi, $ (null = jadval)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  aiPriceInputPerM?: number | null;

  @ApiPropertyOptional({
    description: '1 mln chiqish tokeni narxi, $ (null = jadval)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  aiPriceOutputPerM?: number | null;

  @ApiPropertyOptional({
    description:
      'Keshdan o‘qilgan 1 mln kirish tokeni narxi, $ (null = rasmiy / oddiy kirish)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  aiPriceCachedInputPerM?: number | null;

  @ApiPropertyOptional({
    description: 'Ovoz modeli: 1 mln kirish (audio) tokeni narxi, $',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  aiSpeechPriceInputPerM?: number | null;

  @ApiPropertyOptional({
    description: 'Ovoz modeli: 1 mln chiqish tokeni narxi, $',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  aiSpeechPriceOutputPerM?: number | null;

  @ApiPropertyOptional({
    description: 'Qidiruv (embedding) modeli: 1 mln kirish tokeni narxi, $',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  aiEmbedPriceInputPerM?: number | null;

  @ApiPropertyOptional({
    enum: AI_TASK_CHOICES,
    description: 'Qidiruv provayderi',
  })
  @IsOptional()
  @IsIn(AI_TASK_CHOICES)
  aiEmbedProvider?: AiTaskChoice;

  @ApiPropertyOptional({ description: 'Qidiruv modeli; bo‘sh — standart' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  aiEmbedModel?: string | null;

  @ApiPropertyOptional({
    enum: AI_TASK_CHOICES,
    description: 'Ovoz (STT) provayderi',
  })
  @IsOptional()
  @IsIn(AI_TASK_CHOICES)
  aiSpeechProvider?: AiTaskChoice;

  @ApiPropertyOptional({ description: 'Ovoz (STT) modeli; bo‘sh — standart' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  aiSpeechModel?: string | null;

  @ApiPropertyOptional({
    enum: AI_TASK_CHOICES,
    description: 'TTS (matn→ovoz) provayderi',
  })
  @IsOptional()
  @IsIn(AI_TASK_CHOICES)
  aiTtsProvider?: AiTaskChoice;

  @ApiPropertyOptional({
    description: 'TTS ovoz nomi (uz-UZ-MadinaNeural / Sardor)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  aiTtsModel?: string | null;

  @ApiPropertyOptional({
    description: 'TTS narxi — 1 mln belgi, $; null = o‘chirish',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  aiTtsPriceInputPerM?: number | null;

  @ApiPropertyOptional({
    description: 'Azure Speech API kaliti; bo‘sh string = o‘chirish',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  azureSpeechApiKey?: string;

  @ApiPropertyOptional({
    description: 'Azure Speech region (eastus, westeurope…)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  azureSpeechRegion?: string | null;

  @ApiPropertyOptional({ description: 'BotFather token; bo‘sh = o‘chirish' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  telegramBotToken?: string;

  @ApiPropertyOptional({ example: 'CleanetBot' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  telegramBotUsername?: string;

  @ApiPropertyOptional({ description: 'Webhook secret; bo‘sh = o‘chirish' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  telegramWebhookSecret?: string;

  @ApiPropertyOptional({
    description: 'Gemini API key; bo‘sh string = o‘chirish',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  geminiApiKey?: string;

  @ApiPropertyOptional({
    example: 'gemini-2.5-flash',
    description: 'Gemini model nomi (bo‘sh = default)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  geminiModel?: string;

  @ApiPropertyOptional({
    enum: LLM_PROVIDERS,
    description: 'AI yordamchi provayderi',
  })
  @IsOptional()
  @IsIn(LLM_PROVIDERS)
  llmProvider?: LlmProvider;

  @ApiPropertyOptional({
    description: 'Anthropic (Claude) API kaliti; bo‘sh string = o‘chirish',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  anthropicApiKey?: string;

  @ApiPropertyOptional({
    example: 'claude-opus-5-5',
    description: 'Claude model nomi (bo‘sh = default)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  anthropicModel?: string;

  @ApiPropertyOptional({
    description: 'DeepInfra API kaliti; bo‘sh string = o‘chirish',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  deepinfraApiKey?: string;

  @ApiPropertyOptional({
    example: 'deepseek-ai/DeepSeek-V4-Flash',
    description:
      'DeepInfra model id (erkin matn). Qwen/Llama ham shu yerga yoziladi.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  deepinfraModel?: string;

  @ApiPropertyOptional({
    description:
      'Yandex Geocoder API kaliti; bo‘sh = o‘chirish (Nominatim zaxira)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  yandexGeocoderApiKey?: string;

  @ApiPropertyOptional({
    description:
      'Yandex manzil qidiruvini yoqish/o‘chirish (kalit o‘chirilmaydi)',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  yandexGeocoderEnabled?: boolean;

  @ApiPropertyOptional({
    example: 'otp@cleanet.uz',
    description: 'Eskiz API email',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  eskizEmail?: string;

  @ApiPropertyOptional({
    description: 'Eskiz API paroli; bo‘sh string = o‘chirish',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  eskizPassword?: string;

  @ApiPropertyOptional({
    example: '4546',
    description: 'Eskiz sender / alpha-name (bo‘sh = default 4546)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  eskizFrom?: string;

  @ApiPropertyOptional({
    example: 300,
    description:
      'Korxonaga oyiga mijoz SMS qismlari chegarasi (0 — cheklanmagan)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  smsMonthlyCompanyLimit?: number;

  @ApiPropertyOptional({
    description:
      "SMS'ning umumiy o'chirgichi — o'chiq bo'lsa hech qanday SMS ketmaydi",
  })
  @IsOptional()
  @IsBoolean()
  smsEnabled?: boolean;

  @ApiPropertyOptional({ example: 20, description: 'Reklama SMS ustamasi, %' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(500)
  smsPromoMarkupPct?: number;

  @ApiPropertyOptional({
    example: 100000,
    description: 'SMS balansini eng kam to‘ldirish, so‘m',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(100000000)
  smsTopupMin?: number;

  @ApiPropertyOptional({
    example: 300000,
    description: 'Eskiz balansida kirish kodlari uchun zaxira, so‘m',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000000)
  smsServiceReserve?: number;

  @ApiPropertyOptional({
    example: 20000,
    description: 'Aksiya SMS bir martalik sovg‘asi, so‘m (0 — o‘chiq)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000000)
  smsPromoGift?: number;

  @ApiPropertyOptional({
    example: 2,
    description: 'Bir mijozga 30 kunda ko‘pi bilan nechta xabarnoma SMS’i',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  smsPromoMonthlyMax?: number;

  @ApiPropertyOptional({
    description: 'Korxona SMS balansini Click orqali to‘ldirish ochiqmi',
  })
  @IsOptional()
  @IsBoolean()
  smsTopupEnabled?: boolean;

  @ApiPropertyOptional({
    example: 370,
    description: 'Taxmin uchun reklama SMS qismi narxi (Eskiz), so‘m',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  smsPromoPartPrice?: number;

  @ApiPropertyOptional({
    example: 170,
    description: 'Taxmin uchun xizmat SMS qismi narxi (Eskiz), so‘m',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  smsServicePartPrice?: number;

  @ApiPropertyOptional({
    example: 1.5,
    nullable: true,
    description:
      'Click komissiyasi, foiz (SMS foydasi hisobi uchun); null — kiritilmagan',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(20)
  clickFeePct?: number | null;

  @ApiPropertyOptional({
    example: 'https://api.cleanet.uz',
    description:
      'Ommaviy API URL (Telegram/telefoniya webhook). Bo‘sh = o‘chirish, env zaxira.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  publicApiBaseUrl?: string;

  @ApiPropertyOptional({
    description: 'Click orqali obuna to‘lovini yoqish/o‘chirish',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  clickEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Click merchant_id' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clickMerchantId?: string;

  @ApiPropertyOptional({ description: 'Click service_id' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clickServiceId?: string;

  @ApiPropertyOptional({ description: 'Click merchant_user_id' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clickMerchantUserId?: string;

  @ApiPropertyOptional({
    description: 'Click secret_key; bo‘sh string = o‘chirish',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  clickSecretKey?: string;

  @ApiPropertyOptional({ description: 'Meta App ID' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  metaAppId?: string;

  @ApiPropertyOptional({
    description: 'Meta App Secret; bo‘sh string = o‘chirish',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  metaAppSecret?: string;

  @ApiPropertyOptional({ description: 'Meta Unified login config_id' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  metaLoginConfigId?: string;

  @ApiPropertyOptional({
    description: 'true — webhook tekshiruv so‘zini yangidan yaratish',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  metaRegenerateVerifyToken?: boolean;

  @ApiPropertyOptional({ example: '+998935221776' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  supportPhone?: string;

  @ApiPropertyOptional({ example: '+998935221776' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  salesPhone?: string;

  @ApiPropertyOptional({ example: '@Abbosbek_Ibragimof' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  contactTelegram?: string;

  @ApiPropertyOptional({ example: '@cleanet_uz' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  contactTelegramChannel?: string;

  @ApiPropertyOptional({ example: 'abodeveloper2811@gmail.com' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactEmail?: string;

  @ApiPropertyOptional({ example: '@cleanet.uz' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactInstagram?: string;

  @ApiPropertyOptional({ example: 'https://facebook.com/cleanet' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactFacebook?: string;

  @ApiPropertyOptional({ example: 'cleanet.uz' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactWebsite?: string;

  @ApiPropertyOptional({ example: '1.0.0' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  platformVersion?: string;

  /** Bayram qori: `{enabled, from, to}`, sanalar yilsiz `MM-DD`. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  snowMode?: Record<string, unknown>;
}
