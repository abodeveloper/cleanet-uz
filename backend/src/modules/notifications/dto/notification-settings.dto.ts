import { IsObject } from 'class-validator';

export class UpdateNotificationSettingsDto {
  // { "<topicKey>": { "in_app": bool, "sms": bool, "telegram": bool } }
  @IsObject()
  preferences: Record<string, Record<string, boolean>>;
}

/**
 * Shaxsiy sozlama: { "problem" | "workshop" | "routine": { inApp, phone } }.
 * Shakl serverda `sanitizeWatchPreferences` bilan tozalanadi.
 */
export class UpdateMyNotificationPreferencesDto {
  @IsObject()
  preferences: Record<string, { inApp: boolean; phone: boolean }>;
}
