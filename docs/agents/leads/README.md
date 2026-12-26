# Leads — index

Applies to: `backend/src/modules/order-requests/**`, `backend/src/modules/marketing/**`, `backend/src/modules/meta/**`, `backend/src/modules/telephony/**`, `backend/src/modules/follow-ups/**`, `backend/src/modules/customers/**`
Guard specs: none (each file below lists its own)
Last verified: 2026-11-30

A lead (murojaat, `customer_order_requests`) is one person's interest in one channel; the page
«Murojaatlar» (`/order-requests`) is the single workspace for them. Terms: [glossary](../glossary.md).
Decision history: [ADR 0008](../../decisions/0008-leads-notifications.md) (sections B–E).

| File | Read when |
|---|---|
| [request-lifecycle.md](request-lifecycle.md) | Call outcomes («Kelishildi», «Javob bermadi», «Keyinroq», «Voz kechdi», «Soxta», «Boshqa masala»), conversion to an order, cancel reason, missed/answered-unlogged calls, «Qo'ng'iroq keldi» |
| [people-and-stages.md](people-and-stages.md) | Customer stage (Qiziqqan / Mijoz / Doimiy / Yo'qotilgan), «new customers» counting, nameless person, duplicate cards and merge |
| [ai-brief.md](ai-brief.md) | AI for the operator: the order draft from a chat, the exact day and hour, the short summary |
| [inbox-workspace.md](inbox-workspace.md) | The list (scope × view), layout, assignment and auto-assign, who is notified, AI quiet after a human, quick replies, the menu places of customer work |
| [reports-and-marketing.md](reports-and-marketing.md) | «Murojaatlar bo'yicha», lead funnel, winback, AI lead findings, channel vs source, «Reklama», ad referral |
| [meta-instagram.md](meta-instagram.md) | Meta app and webhook, connecting a company's Instagram, Direct → lead, 24-hour reply window, Instagram AI agent |

Neighbours: lead notification text and delivery — [../notifications/README.md](../notifications/README.md);
Telegram customer bot and its AI — `docs/agents/customer-bot/README.md`; customer SMS — [../eskiz-sms-rules.md](../eskiz-sms-rules.md).
