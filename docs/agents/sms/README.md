# SMS (Eskiz) — index

Applies to: `backend/src/modules/sms/**`, `backend/src/modules/promo-sms/**`, `backend/src/modules/sms-balance/**`
Guard specs: `backend/src/modules/sms/customer-sms.spec.ts`
Last verified: 2026-11-30

All SMS goes through the platform's ONE Eskiz account. Two separate paths exist and must not be
mixed: the SERVICE path (code, order status, payment/debt reminder — fixed templates only) and the
PROMO path (advertising, only to people who agreed). Read the contract file FIRST — breaking it means
penalties and a cut-off. Decisions: [ADR 0007](../../decisions/0007-customer-channels.md).

| File | Read when |
|---|---|
| [../eskiz-sms-rules.md](../eskiz-sms-rules.md) | ALWAYS before changing SMS code: the Eskiz contract №3096-2026 — what is allowed / forbidden, penalties, consent and opt-out, price, moderation, characters |
| [customer-sms](customer-sms.md) | Service SMS templates, the three-layer policy, the company SMS short name, the login-code template (and its temporary fallback), Eskiz template state |
| [kabinet-web-login](kabinet-web-login.md) | Signing in to the cabinet from a browser: SMS code, Telegram ticket, code rules, web session |
| [promo-and-balance](promo-and-balance.md) | Promo SMS («SMS xabarnoma»), consent to receive it, the company SMS balance |
| [sms-money-screens](sms-money-screens.md) | The «SMS» section (Hisob, Xabarnomalar, Avtomatik xabarlar): where the owner sees SMS money and SMS settings, Click return page |
| [platform-sms-page](platform-sms-page.md) | Super admin «SMS xizmati» (`/platform/sms`): «Korxonalar» overview, «To'ldirishlar», «Sozlamalar» (four cards: Eskiz verdict, money rules, connection, templates) |

Staff password-reset SMS is described in [customer-sms](customer-sms.md#the-platforms-one-eskiz-account); the
auth side belongs to the auth docs.
