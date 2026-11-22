# Omnichannel messaging inboxes for sales (Instagram DM, Messenger, WhatsApp, Telegram) — state as of 2025–2026

Scope: Kommo (ex-amoCRM), Respond.io, Bitrix24 Open Channels, Intercom, ManyChat, Wazzup (Wazzup24), Chatplace, Radist.Online, i2crm (+ Umnico, DoveChat, Chotam as Bitrix24 marketplace connectors). Research done 2026-11-18. Many pricing figures come from third-party (often competitor) blogs because official pricing pages blocked fetching or rendered little text; this is flagged per claim.

## 1. Which channels each supports and how (official API vs unofficial); Telegram specifically

### Takeaway
Western tools (Respond.io, Intercom, ManyChat) connect only through official APIs: WhatsApp via the Cloud/Business API, Instagram/Messenger via Meta, Telegram via a **BotFather bot only** — none of them support a personal Telegram account, and Respond.io and Intercom have open feature requests for Telegram Business. CIS tools (Wazzup, Radist, i2crm, Umnico, DoveChat) differentiate by also connecting **personal WhatsApp and personal Telegram accounts** (QR login = unofficial/user-session), plus MAX, VK, Avito — the main thing CIS sales teams want, at the cost of ban risk. Kommo sits in between (official WhatsApp + a free "WhatsApp Lite" personal-number option).

### Cited Findings
**Kommo**
- All plans include the unified inbox; WhatsApp, Instagram, Telegram and 100+ integrations can be connected from Base — [Kommo help: subscription plans overview](https://support.kommo.com/docs/kommo-subscription-plans-overview) (via search summary).
- Channel limits (checked 2026-11-05): WhatsApp numbers and Instagram accounts — Base 1 included (+1 per added user), Advanced 3 included (+1 per user), Pro/Enterprise unlimited; Facebook pages and Telegram unlimited on all plans; TikTok 1 — [SetSmart: Kommo pricing 2026](https://setsmart.io/blog/kommo-pricing) (competitor source).
- "WhatsApp Lite" is a free integration for a personal number that "does not support broadcasts, templates, automations or multiple users"; official WhatsApp has no Kommo per-message fee, Meta fees apply — [SetSmart](https://setsmart.io/blog/kommo-pricing).
- Kommo offers a Chats API for third parties to register custom chat channels (channel registered via Kommo support checklist; requests to amojo.kommo.com signed with channel secret, X-Signature header) — [Kommo developers: connecting chat channel](https://kommo.com/developers/content/chats/connecting-chat-channel), [Registering a new channel](https://kommo.com/developers/content/chats/register-chat-channel). This is how CIS connectors (Wazzup, Radist, i2crm) plug personal WhatsApp/Telegram into Kommo — [Radist: Telegram + Kommo and Bitrix24](https://radist.online/en/telegram/).

**Respond.io**
- Telegram: "To connect a Telegram Channel, a Telegram Bot is required"; personal accounts not supported; BotFather bot token; Telegram Business Account and Premium bots can't be added; if a contact blocks the bot you can't message them; clicking "Start" creates a Contact but no conversation until they write; inbound video ≤20 MB — [respond.io help: Telegram](https://respond.io/help/telegram/telegram).
- Open roadmap request "Telegram: Support Business Mode Bot Connections" — [respond.io roadmap](https://roadmap.respond.io/feature-request/p/telegram-support-business-mode-bot-connections).
- WhatsApp connected with Respond.io as a Meta Business Solution Provider; also TikTok, Instagram, Facebook, WhatsApp/VoIP calls — [eesel.ai: Respond.io pricing 2026](https://www.eesel.ai/blog/respond-io-pricing) (third-party).

**Intercom**
- Channels per Intercom docs as cited by a comparison page: Messenger (web/iOS/Android), email, phone, WhatsApp, SMS, Facebook, Instagram, Telegram, Slack — [Converge: Intercom vs Respond.io](https://converge-static.pages.dev/compare/intercom-vs-respond-io) (competitor). Fin pricing page lists Email, Messenger, Slack, WhatsApp, SMS, Instagram, Facebook Messenger, Fin over API — [fin.ai/pricing](https://www.fin.ai/pricing).
- Community idea "Add Telegram Business functionality" still open (i.e. Telegram is bot-based) — [Intercom community](https://community.intercom.com/ideas/add-telegram-business-functionality-15293).
- Tier requirements for social/WhatsApp conflict between sources (one says WhatsApp/Telegram inbound free on all plans; others say higher tier) — [Converge](https://converge-static.pages.dev/alternatives/intercom); unresolved.

**ManyChat**
- Channels: Instagram, TikTok, Messenger, Telegram (Free plan: pick 2 of these), WhatsApp and SMS/email only on paid; WhatsApp has separate per-message charges — [eesel.ai: ManyChat pricing](https://www.eesel.ai/blog/manychat-pricing), [Featurebase: Manychat pricing 2026](https://www.featurebase.app/blog/manychat-pricing) (third-party). ManyChat is a bot/marketing automation tool first, inbox second; reviewers note flows must be rebuilt separately per channel — [Featurebase review](https://www.featurebase.app/blog/manychat-review).

**Bitrix24 Open Channels (Открытые линии)**
- Native wizard for Instagram Direct: one open line per Instagram account; post comments also arrive as dialogs and operator replies go to DMs — [Bitrix24 helpdesk 26720572](https://helpdesk.bitrix24.ru/open/26720572/).
- Personal WhatsApp/Telegram come through marketplace apps that register as Open Channels connectors: ChatB24 (WhatsApp, Telegram personal, MAX — routing/queues/stats via native Open Lines) — [ChatB24 app](https://www.bitrix24.ru/apps/app/iptroshin.chatb24_whatsapp_telegram_i_max_v_otkrytykh_liniyakh/); Umnico (Telegram personal + bot, WhatsApp incl. Business API, Instagram, Facebook) — [Umnico app](https://www.bitrix24.ru/apps/app/umnico.app); DoveChat (Telegram Bot 1 000 ₽/mo, Telegram User 1 200 ₽/mo, WhatsApp via Green API 1 500 ₽/mo per channel) — [DoveChat app](https://www.bitrix24.ru/apps/app/flyunicorn.dovechat/); Chotam (WhatsApp only via official WABA, no unofficial methods) — [Chotam app](https://www.bitrix24.ru/apps/app/chotam.chotam_whatsapp_vk_telegram_odnoklassniki_youtube_instagram_fb_v/); "Telegram Business" connector app — [bitrix24.ru app](https://www.bitrix24.ru/apps/app/manaorf.connector_tg_b24/).
- Custom Open Channels connector can be self-built as a local server app (user + token, handler path) — [Habr: own WhatsApp/Telegram connector](https://habr.com/en/articles/954652).

**Wazzup (Wazzup24)**
- Telegram personal account connects by QR code in the Telegram app; bot by token; first-message-to-client possible from personal Telegram and regular WhatsApp, not from a Telegram bot — [Bitrix24 helpdesk 26927854 (Wazzup)](https://helpdesk.bitrix24.ru/open/26927854/).
- Tariffs (aggregator data): Free up to 500 dialogs/mo; Start 1 000 ₽ incl. WhatsApp, MAX, Telegram Personal, Viber; Max 6 000 ₽ per channel/mo — [toolfox.ru](https://toolfox.ru/services/s/wazzup); Pro 4 000 ₽ — [startpack.ru](https://startpack.ru/application/wazzup); English site shows USD prices (e.g. $15 Start, $90 Max) — [wazzup24.com](https://wazzup24.com/). Official RU/EN price pages returned 403 to fetching; prices conflict.
- Has its own WABA offering with Meta rules (e.g. link-domain bans) — [Wazzup help: WABA bans](https://wazzup24.com/help/how-to-set-up/waba-bans/).

**Radist.Online / i2crm / Chatplace**
- Radist: messengers + payments into amoCRM/Kommo and Bitrix24; integrations by WhatsApp, Telegram, MAX, VK, Avito (Instagram not listed); Telegram account ~1 000 ₽/mo "Standard" — [docs.radist.online integrations](https://docs.radist.online/en/our-products/integrations/), [radist.online Telegram](https://radist.online/en/telegram/).
- i2crm: WhatsApp, Telegram, MAX, VK, Avito, Instagram into amoCRM, Bitrix24 and others; 7-day trial; prices not found — [toolfox.ru i2crm](https://toolfox.ru/services/s/i2crm). Meta is designated extremist/banned in Russia, which affects Instagram support in RU services — [sostav.ru](https://www.sostav.ru/blogs/263448/41009).
- Chatplace: Instagram Direct + Telegram bot builder (auto-replies, funnels, lead magnets, subscription-check, gamification); free plan 1 bot, no employees, no AI, "powered by ChatPlace.io" branding — [Chatplace help: plans](https://help.chatplace.io/en/articles/9315576-chatplace-plans); paid ~690 ₽ ("Продвинутый") and 1 990 ₽ ("Бизнес")/mo per aggregator — [toolfox.ru](https://toolfox.ru/services/s/chatplace); Bitrix24 app exists — [Chatplace Bitrix24 app](https://www.bitrix24.ru/apps/app/chatplace.master/). It is a bot/lead-capture tool, not a full CRM inbox.

**Telegram Business (official third path)**
- Official Telegram "connected business bots": a user connects one bot to their account (no Premium required), bot receives business messages and can reply on the user's behalf (marked via_business_connection) — [core.telegram.org: connected business bots](https://core.telegram.org/api/bots/connected-business-bots). Bot API: `business_connection_id` parameter; reply right limited to chats active in last 24 h and only if owner enabled it — [TelegramBots book: Business](https://telegrambots.github.io/book/4/business.html).

### Inferences
- For a business that sells via its owner's personal Telegram, the only official route is Telegram Business connected bot (24 h reply window, one bot per account); mainstream inboxes don't support it yet, CIS tools use unofficial user sessions instead.
- Bot-only Telegram (Respond.io/Intercom/ManyChat) can't initiate contact — the customer must message first.

### Gaps
- Official current prices for Wazzup, Intercom, ManyChat, Respond.io could not be fetched directly (403/JS-rendered); numbers are third-party.
- Whether Kommo natively supports Telegram personal accounts (vs. bot) not confirmed.
- No reliable data found on Radist/i2crm pricing.

## 2. Ownership, assignment, cross-channel contact merge, conversation → lead → deal

### Takeaway
Kommo is the most "chat-first sales CRM": every new chat lands as a lead in an "Incoming leads" stage of the pipeline, with Salesbot automation (Advanced+). Bitrix24 Open Channels create CRM leads/deals with native queues/distribution. Respond.io offers merging of duplicate profiles (suggested when phone numbers match) but its pipeline is lightweight (lifecycle stages; CRM via HubSpot etc.). CIS connectors (Wazzup/Radist/i2crm) don't own the deal — they push chats into the host CRM (amoCRM/Bitrix24) and create contact/deal there. Cross-channel merge of Instagram and Telegram identities is generally manual because there's no shared identifier.

### Cited Findings
- Kommo: leads in the "Incoming leads" stage count toward lead limits; active leads per seat Base 2 500 / Advanced 5 000 / Pro 10 000; 24-hour warning before new leads from chats are blocked at limit — [SetSmart](https://setsmart.io/blog/kommo-pricing).
- Kommo Salesbot (no-code bots) only on Advanced+; AI agent removed from Base for new customers on 2026-06-01; AI replies ~15 credits each (~83 replies/mo per Advanced seat) — [SetSmart](https://setsmart.io/blog/kommo-pricing).
- Respond.io contact merge: duplicates flagged when channels share the same phone number; merge combines channels, messages, events, comments into one profile, then agent picks channel in composer — [respond.io blog: merge contacts](https://respond.io/blog/merge-contacts). Merge is on Starter per [eesel.ai](https://www.eesel.ai/blog/respond-io-pricing) search summary. Reconnecting a deleted Telegram channel creates new contacts instead of merging — [respond.io help: Telegram](https://respond.io/help/telegram/telegram). A user request asks to move conversations between channels — [respond.io roadmap](https://roadmap.respond.io/feature-request/p/merge-contacts-feature-from-multiple-channels).
- Bitrix24: ChatB24 states routing to operators, queues, rights and statistics run by native Open Lines tools — [ChatB24](https://www.bitrix24.ru/apps/app/iptroshin.chatb24_whatsapp_telegram_i_max_v_otkrytykh_liniyakh/).
- Wazzup webhooks include contact-creation and deal-creation events; deal webhook requires contact webhook subscription; chat window can be embedded in a CRM via iFrame with a "Deals" dropdown — [Wazzup API webhooks](https://wazzup24.com/help/api-en/webhooks/), [Wazzup chat window iFrame](https://wazzup24.com/help/api-en/chat-window-iframe/) (via search summary).

### Inferences
- Instagram identities (IGSID) and Telegram user/bot IDs carry no phone number, so phone-based auto-merge (Respond.io) mostly works for WhatsApp/SMS; Instagram↔Telegram merges require an agent action or the customer sharing a phone (e.g. Telegram contact share).
- Pattern across tools: chat → contact (auto) → lead/deal in an "unsorted/incoming" stage → assignment → pipeline stages; the "order" step lives in the CRM/ERP, not the inbox.

### Gaps
- Kommo's Unsorted/Incoming-lead mechanics and duplicate-merge behavior across channels not documented in fetched sources.
- Intercom's lead/deal handling (it's support-first; deals typically via Salesforce/HubSpot) not verified.

## 3. Integration model: can a SaaS/ERP embed these per tenant?

### Takeaway
Best fit for embedding per-tenant: **Wazzup** (explicit partner/child-account model, WAuth "connect by button", per-client tokens, webhooks, embeddable chat iFrame) and **Kommo Chats API** (the reverse direction — plugging your channel into Kommo). Respond.io has a developer API and webhooks but gated by plan (webhooks/HTTP in Advanced). Building directly on official APIs (Meta Cloud API, Instagram Messaging, Telegram Bot/Business) avoids per-seat middlemen but means owning Meta app review and BSP onboarding.

### Cited Findings
- Wazzup: three API connection methods; API key for debugging/non-public; WAuth for marketplace integrations so the user connects "by button"; partner generates a CRM key sent in webhook headers; for partners: child-account API key from client cabinet, public webhook URL, CRM access token — [Wazzup connection methods](https://wazzup24.com/help/api-en/connection-methods/), [WAuth](https://wazzup24.com/help/api-en/wauth/).
- Wazzup webhooks: PATCH/GET `https://api.wazzup24.com/v3/webhooks`, expects 200 OK, 30 s timeout; partners subscribe per end-customer with `client_access_token` — [Wazzup webhooks](https://wazzup24.com/help/api-en/webhooks/); partner notifications page — [Wazzup for partners](https://wazzup24.com/help/for-partners/notifications-for-partners/).
- Kommo Chats API: channel registration via support checklist; signed requests; integration only sees chats it created; queue-based messaging; Chats API add-on methods available on Trial, Pro, Enterprise and Technical plans; developers report doc inconsistencies (webhook gives chat_id but send needs dialog uuid; disconnect POST vs DELETE) — [Kommo developers](https://www.kommo.com/developers/content/chats/development/), [Chats API add-on](https://developers.kommo.com/reference/chats-api-add-on), [developer forum](https://developers.kommo.com/discuss/686d65c1f191570033e53f6d).
- Respond.io: Growth — Zapier, Make, developer API; Advanced — HTTP requests in workflows + incoming/outgoing webhooks; Enterprise — higher API limits — [eesel.ai](https://www.eesel.ai/blog/respond-io-pricing).
- Bitrix24 Open Channels accept custom connectors via REST local/marketplace apps — [Habr](https://habr.com/en/articles/954652).

### Inferences
- For a multi-tenant SaaS, a reseller-style middleware (Wazzup) gives fastest personal-WhatsApp/Telegram coverage; official APIs directly are better long-term for a single Telegram bot per tenant (already free) and Instagram/Messenger (one Meta app, per-tenant page tokens).

### Gaps
- Wazzup partner commission/wholesale pricing not found. Respond.io partner/reseller program not researched. Integration-schemes page (403) not read in full.

## 4. Pricing and reliability / ban risks

### Takeaway
Two pricing models: per seat (Kommo $25–45/user/mo with 6-month prepay minimum; Intercom seats + Fin $0.99/resolution) and per contact/channel (Respond.io from $79/mo yearly for 1 000 monthly active contacts; ManyChat by active contacts from $17; Wazzup/DoveChat/Radist per channel ~1 000–1 500 ₽/mo). Meta WhatsApp fees are always extra. Unofficial personal WhatsApp/Telegram connectors carry ban risk; evidence is mostly anecdotal/vendor-blog.

### Cited Findings
- Kommo (EN page, checked 2026-11-05): Base $25, Advanced $35, Pro $45 per user/mo; Spanish/LatAm Base $20, Advanced $30; no monthly plan, 6-month minimum prepaid, non-refundable; Base/Advanced +$10 (EN) on 2026-09-01; regional pricing by billing country — [SetSmart](https://setsmart.io/blog/kommo-pricing) (competitor). Older $15/user listings on G2 outdated — [G2](https://www.g2.com/products/kommo/pricing).
- Respond.io (yearly): Starter $79/mo (5 users), Growth $159 (10 users, $12/100 extra MAC), Advanced $279 ($15/100 MAC); MAC = any contact you chat with in billing month; no WhatsApp markup — [eesel.ai](https://www.eesel.ai/blog/respond-io-pricing); Growth $199 monthly billing per [Converge](https://converge-static.pages.dev/compare/respond-io-vs-converge). Reviewers: occasionally slow, can't edit/delete messages — [eesel.ai](https://www.eesel.ai/blog/respond-io-pricing).
- ManyChat: new pricing from 2026-03-02 for new accounts (help center), tiers reported Free (25 contacts), Essential $17, Pro $39, Business $99 (7 500 contacts), Advanced $199; overage ~$0.004/contact — [eesel.ai](https://www.eesel.ai/blog/manychat-pricing), [ManyChat help](https://help.manychat.com/hc/en-us/articles/25800308984988).
- Intercom: seat price claims conflict ($45/user Plus vs $99/seat); Fin $0.99/resolution (~$990 per 1 000 resolutions on top of seats) — [Featurebase: Intercom pricing](https://featurebase.app/blog/intercom-pricing), [fin.ai/pricing](https://www.fin.ai/pricing).
- Ban risk: GREEN-API (vendor of unofficial API) suggests ~10–15 messages/day for a "warmed" Telegram account, 3–5 for new — unverified vendor claim — [green-api.com](https://green-api.com/articles/these-tips-will-help-you-avoid-bans-in-wa-tg-and-max/); Habr Q&A user reports WhatsApp mass-banning bot accounts (anecdotal) — [qna.habr.com](https://qna.habr.com/q/637177); Telegram spam-block after user complaints (low-reliability) — [teletype.in](https://teletype.in/@spravkins/7ggXe_DWppV). Official WABA also has bans for policy (e.g. link domains) — [Wazzup WABA bans](https://wazzup24.com/help/how-to-set-up/waba-bans/).
- Kommo WhatsApp Meta fees: templates, service messages beyond 1 000/number/mo from 2026-10-01, utility templates in 24 h window — [SetSmart](https://setsmart.io/blog/kommo-pricing) (verify against Meta).

### Inferences
- Replying to inbound conversations from a personal account is low-risk compared with cold outbound/broadcasts; bans mostly hit mass first-messages. Official Telegram bot + Business connection is ban-safe but limited (24 h reply window, customer-initiated).

### Gaps
- No quantitative ban-rate data from any vendor; no independent review aggregation for Wazzup/Radist/i2crm reliability.
- Meta 2026 WhatsApp pricing changes cited only via Kommo competitor blog.
