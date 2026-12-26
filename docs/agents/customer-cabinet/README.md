# Customer cabinet (Telegram Mini App + web) — index

Applies to: `backend/src/modules/customer-app/**`, `backend/src/modules/customer-family/**`, `backend/src/modules/announcements/**`, `backend/src/modules/articles/**`, `frontend/src/pages/customer-app/**`
Guard specs: `backend/src/modules/customer-app/customer-app.spec.ts`, `backend/src/modules/announcements/announcement-rules.spec.ts`
Last verified: 2026-11-30

The customer cabinet («Kabinet») is the customer-facing Mini App opened from the company bot, and the
same app in a plain browser. It lives BESIDE the bot. Browser login (phone + SMS code, Telegram ticket)
is documented with SMS: [../sms/kabinet-web-login](../sms/kabinet-web-login.md). Decisions:
[ADR 0007](../../decisions/0007-customer-channels.md). Terms: [glossary](../glossary.md).

| File | Read when |
|---|---|
| [auth-and-access](auth-and-access.md) | Cabinet token, guest mode, linking a number, the write path (requests / payment / rating), the frontend isolation |
| [addresses](addresses.md) | Addresses (one list for staff and the customer), the main address, linked accounts |
| [screens-and-announcements](screens-and-announcements.md) | Screens, status texts, look, menu, calculator, addresses, «Xabarlar» feed, cabinet languages, announcements (`/announcements`) |
| [articles](articles.md) | «Maqolalar»: evergreen tips, samples, AI draft, bot message, results |
| [family-profile](family-profile.md) | A relative following orders («yaqin»), the customer editing his profile, changing the main phone number |

Bot side of the same flows: [../customer-bot/README.md](../customer-bot/README.md).
