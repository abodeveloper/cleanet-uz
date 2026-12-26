import { describe, expect, it } from 'vitest';
import { settingsErrorPlace } from './settings-save-problem';

type Errors = Parameters<typeof settingsErrorPlace>[0];
const place = (errors: unknown) => settingsErrorPlace(errors as Errors);

/** Xato ko'rinmayotgan bo'limda bo'lsa ham rahbar uni topsin. */
describe('settingsErrorPlace', () => {
  it('xato yo‘q — joy ham yo‘q', () => expect(place({})).toBeNull());

  it.each([
    [{ telegramBotToken: { message: 'x' } }, { tab: 'customer-bot', section: 'connect' }],
    [{ telegramBotDescription: { message: 'x' } }, { tab: 'customer-bot', section: 'bot' }],
    [{ customerBot: { welcomeRu: { message: 'x' } } }, { tab: 'customer-bot', section: 'bot' }],
    [{ customerBot: { sloganUz: { message: 'x' } } }, { tab: 'customer-bot', section: 'kabinet' }],
    [{ customerBot: { aiFoundedYear: { message: 'x' } } }, { tab: 'customer-bot', section: 'kabinet' }],
    [{ customerBot: { rating: { message: 'x' } } }, { tab: 'customer-bot', section: 'orders' }],
    [{ customerBot: { close: { message: 'x' } } }, { tab: 'rules-leads' }],
    [{ timingRules: { lead_silent_days: { message: 'x' } } }, { tab: 'rules-leads' }],
    [{ timingRules: { promise_hour: { message: 'x' } } }, { tab: 'rules-orders' }],
    [{ customerBot: { aiFaq: [undefined, { a: { message: 'x' } }] } }, { tab: 'customer-bot', section: 'ai' }],
    [{ waiverMaxAmount: { message: 'x' } }, { tab: 'rules-orders' }],
    [{ name: { message: 'x' } }, { tab: 'company' }],
  ])('%j', (errors, expected) => {
    expect(place(errors)).toEqual({ ...expected, message: 'x' });
  });
});
