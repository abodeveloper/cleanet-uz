# Customer bot (Telegram) — index

Applies to: `backend/src/modules/telegram-bot/**`, `backend/src/modules/customer-bot-ai/**`, `backend/src/modules/portfolio/**`
Guard specs: `backend/src/modules/telegram-bot/telegram-bot-split.spec.ts`, `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.spec.ts`
Last verified: 2026-11-30

The customer bot is the company's Telegram bot for CUSTOMERS (order request, rating,
payment, language, AI answers). It is NOT the Cleanet platform bot (staff only). New
decisions in this area go into the matching file below; the cross-area rationale is in
[ADR 0007](../../decisions/0007-customer-channels.md). Terms: [glossary](../glossary.md).

| File | Read when |
|---|---|
| [runtime-and-copy](runtime-and-copy.md) | Bot text, buttons, order-flow panel, language, webhook, healer, saving bot settings |
| [price-list](price-list.md) | How prices are named: the server-made list, order, types, channel limits |
| [sales-style](sales-style.md) | The AI's selling tone, hesitation, consent, number, order card |
| [profile-content](profile-content.md) | `/start` greeting, portfolio «Ishlarimiz», contact links, workshop map point, bot avatar |
| [rating-quality](rating-quality.md) | Rating, «Baho va shikoyatlar», complaints, the quality call, «Kimning ishiga» |
| [payments-balance](payments-balance.md) | Customer-facing balance / discount, pay buttons, Click link state |
| [ai-guards](ai-guards.md) | AI free-text answer: facts, number/price checks, language, limits, schedule, order draft, dialog tests |
| [ai-sales-agent](ai-sales-agent.md) | «Operator kerak» handoff, lead rule, chat memory, Instagram AI, consecutive messages |

Related areas (separate docs): the customer cabinet (Mini App) — [customer-cabinet](../customer-cabinet/README.md);
service SMS and the Eskiz contract — [sms](../sms/README.md).
