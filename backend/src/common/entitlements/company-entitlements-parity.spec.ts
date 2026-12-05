import { CustomerSmsService } from '../../modules/sms/customer-sms.service';
import {
  AiDisabledException,
  CompanyAiSettingsService,
} from '../../modules/ai-assistant/company-ai/company-ai-settings.service';
import { TelegramCustomerFlowService } from '../../modules/telegram-bot/telegram-customer-flow.service';
import type { CustomerChannelAccess } from '../subscription/customer-channels';
import { EntitlementInput, resolveEntitlements } from './company-entitlements';
import { COMPANY_FEATURES } from './features';

/**
 * «Asosiy» tarif = bugungi xatti-harakat: `resolveEntitlements` super adminga
 * ko'rsatadigan holat HAQIQIY eshiklar qaroriga teng bo'lishi shart.
 * Holatlar matritsasi bo'yicha: SMS (`policy`), AI (`resolveLlmConfig`),
 * botdagi buyurtma (`settingsFor`).
 */
const CHANNELS: CustomerChannelAccess[] = [
  { serve: true, newWork: true },
  { serve: true, newWork: false },
  { serve: false, newWork: false },
];
const BOOLS = [true, false];

function input(
  channels: CustomerChannelAccess,
  o: {
    smsEnabled?: boolean;
    smsAllowed?: boolean;
    customerSmsEnabled?: boolean;
    aiEnabled?: boolean;
    botOrdering?: boolean;
  },
): EntitlementInput {
  return {
    plan: { code: 'basic', features: COMPANY_FEATURES, overrides: {} },
    channels,
    platform: { smsEnabled: o.smsEnabled ?? true, instagramApp: true },
    company: {
      aiEnabled: o.aiEnabled ?? true,
      smsAllowed: o.smsAllowed ?? true,
      customerSmsEnabled: o.customerSmsEnabled ?? true,
      smsLoginCodes: true,
      botConfigured: true,
      botOrdering: o.botOrdering ?? true,
      botAiEnabled: true,
      instagramConnected: true,
      instagramAiEnabled: true,
      faceLoginRequired: false,
      attendanceEnabled: false,
      telephonyEnabled: false,
      clickOnlineEnabled: false,
      clickConfigured: false,
    },
  };
}

describe('resolveEntitlements ↔ haqiqiy eshiklar', () => {
  it('mijoz SMS: `policy().off` bilan bir xil', async () => {
    for (const smsEnabled of BOOLS)
      for (const smsAllowed of BOOLS)
        for (const customerSmsEnabled of BOOLS) {
          const sms = new CustomerSmsService(
            {} as never,
            {
              findOne: async () => ({
                id: 'co',
                smsAllowed,
                customerSmsEnabled,
              }),
            } as never,
            {
              isSmsEnabled: async () => smsEnabled,
              getSmsMonthlyCompanyLimit: async () => 0,
            } as never,
            {} as never,
            {} as never,
            {} as never,
            {
              has: async () => true,
              limits: async () => ({
                aiMonthlyUsd: null,
                smsMonthlyLimit: null,
              }),
              withPlan: async (_c: string, s: unknown) => s,
              assert: async () => undefined,
            } as never,
          );
          const off = (await sms.policy('co')).off;
          const e = resolveEntitlements(
            input(CHANNELS[0], { smsEnabled, smsAllowed, customerSmsEnabled }),
          ).features.customer_sms;
          const expected = {
            platform: 'platform_off',
            not_allowed: 'not_allowed',
            company: 'owner_off',
          } as const;
          expect(e.reason).toBe(off ? expected[off] : null);
        }
  });

  it('aksiya SMS: `promoOff` bilan bir xil, rahbarning o‘chirgichi yopmaydi', async () => {
    for (const smsEnabled of BOOLS)
      for (const smsAllowed of BOOLS)
        for (const customerSmsEnabled of BOOLS) {
          const sms = new CustomerSmsService(
            {} as never,
            {
              findOne: async () => ({
                id: 'co',
                smsAllowed,
                customerSmsEnabled,
              }),
            } as never,
            {
              isSmsEnabled: async () => smsEnabled,
              getSmsMonthlyCompanyLimit: async () => 0,
            } as never,
            {} as never,
            {} as never,
            {} as never,
            {
              has: async () => true,
              limits: async () => ({
                aiMonthlyUsd: null,
                smsMonthlyLimit: null,
              }),
              withPlan: async (_c: string, s: unknown) => s,
              assert: async () => undefined,
            } as never,
          );
          const off = await sms.promoOff('co');
          expect(off).not.toBe('company');
          const e = resolveEntitlements(
            input(CHANNELS[0], { smsEnabled, smsAllowed, customerSmsEnabled }),
          ).features.promo_sms;
          const expected = {
            platform: 'platform_off',
            not_allowed: 'not_allowed',
          } as const;
          expect(e.reason).toBe(
            off ? expected[off as keyof typeof expected] : null,
          );
        }
  });

  it('AI: `resolveLlmConfig` rad etsa — resolver ham o‘sha sabab bilan', async () => {
    for (const channels of CHANNELS)
      for (const aiEnabled of BOOLS) {
        const svc = new CompanyAiSettingsService(
          {
            findOne: async () => ({
              id: 'co',
              aiEnabled,
              aiKeySource: 'platform',
            }),
          } as never,
          {} as never,
          { getLlmConfig: async () => ({ provider: 'gemini' }) } as never,
          {} as never,
          {} as never,
          { customerChannels: async () => channels } as never,
          {
            has: async () => true,
            withPlan: async (_c: string, s: unknown) => s,
            assert: async () => undefined,
          } as never,
        );
        let gate: string | null = null;
        try {
          await svc.resolveLlmConfig('co');
        } catch (err) {
          gate = (err as AiDisabledException).reason;
        }
        const e = resolveEntitlements(input(channels, { aiEnabled })).features
          .ai_assistant;
        expect(e.reason).toBe(
          gate === 'switch'
            ? 'not_allowed'
            : gate === 'subscription'
              ? 'subscription'
              : null,
        );
      }
  });

  it('botdagi buyurtma: `settingsFor().ordering` bilan bir xil', async () => {
    for (const channels of CHANNELS)
      for (const botOrdering of BOOLS) {
        const flow = Object.create(
          TelegramCustomerFlowService.prototype,
        ) as TelegramCustomerFlowService;
        Object.assign(flow, {
          companyRepo: {
            findOne: async () => ({
              id: 'co',
              customerBotSettings: { ordering: botOrdering },
            }),
          },
          access: { customerChannels: async () => channels },
          features: {
            has: async () => true,
            withPlan: async (_c: string, s: unknown) => s,
            assert: async () => undefined,
          },
        });
        const ordering = (await flow.settingsFor('co')).ordering;
        const e = resolveEntitlements(input(channels, { botOrdering })).features
          .bot_ordering;
        expect(e.active).toBe(ordering);
      }
  });
});
