import type { UserRole } from '@/stores/auth-store';

export type RuleSectionOrigin = 'template' | 'custom';

export interface RuleSection {
  key: string;
  title: string;
  body: string;
  /** Kimga ko'rinadi. Bo'sh — hammaga. */
  roles: UserRole[];
  sortOrder: number;
  origin: RuleSectionOrigin;
  /** Shablon bo'limi korxona tomonidan o'zgartirilganmi. */
  customized: boolean;
  /** Shablonda shu kalit bormi (shablonga qaytarish mumkinmi). */
  fromTemplate: boolean;
}

export interface RulesResponse {
  enabled: boolean;
  version: number;
  /** Joriy foydalanuvchiga tegishli bo'lim kalitlari. */
  mine?: string[];
  sections: RuleSection[];
}

export interface HiddenRuleSection {
  key: string;
  title: string;
  fromTemplate: boolean;
}

export interface RulesEditorResponse extends RulesResponse {
  hidden: HiddenRuleSection[];
}

export interface RuleSectionInput {
  title?: string;
  body?: string;
  roles?: UserRole[];
  sortOrder?: number;
}
