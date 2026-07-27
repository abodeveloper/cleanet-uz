import { IsObject } from 'class-validator';

export class UpdateNotificationSettingsDto {
  // { "<topicKey>": { "in_app": bool, "sms": bool, "telegram": bool } }
  @IsObject()
  preferences: Record<string, Record<string, boolean>>;
}
