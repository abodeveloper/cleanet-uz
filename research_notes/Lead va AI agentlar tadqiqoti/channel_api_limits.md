# Messaging channel API rules and limits for a multi-tenant AI sales-agent SaaS (Instagram, Messenger, WhatsApp Cloud API, Telegram)

Research date: 2026-11-18. Primary sources (developers.facebook.com, core.telegram.org, telegram.org) are preferred. Third-party sources are marked as such. Meta changed several rules in 2025–2026, so the dates are flagged.

## 1. Instagram & Messenger: messaging window, tags, private replies, ice breakers, rate limits, permissions, review, AI policy

### Takeaway
On both Messenger and Instagram the bot may only reply inside a 24-hour window that the user opens. A Click-to-Messenger or Click-to-Direct ad stretches that window to up to 7 days. A HUMAN_AGENT tag gives 7 days, but only for replies written by a real person, never the AI. Three Messenger "utility" tags stop working on 27 April 2026; Utility templates replace them. Private replies to comments allow one DM within 7 days of the comment. Send API limits are generous: 300 calls per second per Page or IG account. For a SaaS, the hard parts are Advanced Access through App Review, Business Verification, and disclosing automation where law requires it.

### Cited Findings
**Messaging window and tags**
- Messenger's standard window is 24 hours from the user's action. After a Click-to-Messenger or Click-to-Direct ad, it "may last up to 7 days", and promotional content is allowed inside the window. — [Messenger Platform policy overview](https://developers.facebook.com/docs/messenger-platform/policy/policy-overview)
- The Human Agent tag lets a business reply manually within a separate 7-day period. — [Messenger policy overview](https://developers.facebook.com/docs/messenger-platform/policy/policy-overview); for Instagram: "The Human Agent feature allows your app to have a human agent respond to user messages using the human_agent tag within 7 days" — [Instagram Platform overview](https://developers.facebook.com/documentation/instagram-platform/overview.md)
- The Instagram API with Instagram Login gives the same 24-hour window. A Click-to-Direct ad stretches it to up to 7 days, and the Human Agent window is a separate 7-day window. — [IG Messaging API (Instagram Login)](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api)
- Human Agent is listed as its own feature or permission next to `instagram_business_manage_messages` — [Instagram Platform overview](https://developers.facebook.com/documentation/instagram-platform/overview.md). Third parties say it needs App Review, and that automated sends using the tag get rejected with a 400 error — [Chatwoot](https://www.chatwoot.com/hc/user-guide/articles/1745225158-what-is-human-agent-tag-in-instagram-messenger-channel), [Sinch](https://developers.sinch.com/docs/conversation/channel-support/instagram/properties) (third-party; the 400 claim is not verified in Meta docs).
- **Change date:** "Effective April 27th, 2026, all API requests containing the Message Tags CONFIRMED_EVENT_UPDATE, ACCOUNT_UPDATE, and POST_PURCHASE_UPDATE will receive error code 100." An earlier version of the same page said February 10, 2026, and some third parties cite January 12, 2026. — [Send API reference](https://developers.facebook.com/docs/messenger-platform/reference/send-api). Meta's FAQ describes Utility templates (and the Marketing Messages API) as the replacement. — [Marketing Messages on Messenger FAQ](https://developers.facebook.com/documentation/business-messaging/messenger-platform/marketing-messages-on-messenger/faq.md)
- Some tags work only on Messenger, not in the IG Messaging API. `NON_PROMOTIONAL_SUBSCRIPTION` is limited to News Page Index pages. — [Messenger policy overview](https://developers.facebook.com/docs/messenger-platform/policy/policy-overview)

**Private replies to comments (comment → DM)**
- One private reply is allowed within 7 days of the comment. For Instagram Live, the reply is allowed only while the broadcast is live. Further messages require the user to reply, and must then be sent within 24 hours of that reply. — [Private Replies](https://developers.facebook.com/docs/instagram-platform/private-replies)
- Permissions: Instagram Login: `instagram_business_basic` and `instagram_business_manage_comments`. Facebook Login: `instagram_basic`, `instagram_manage_comments` and `pages_read_engagement`. Webhooks: `comments` and `live_comments`. — [Private Replies](https://developers.facebook.com/docs/instagram-platform/private-replies)

**Ice breakers**
- At most 4 questions. They are set through the `messenger_profile` endpoint, taps arrive as `messaging_postbacks`, and they don't show on desktop. — [Ice Breakers (Meta)](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/features/ice-breakers) (summarized via search)

**Rate limits (official)**
- Send API: 300 calls per second per Page or IG Professional account for text, links, reactions and stickers; 10 per second for audio and video. — [Rate limiting](https://developers.facebook.com/docs/messenger-platform/overview/rate-limiting)
- Private Replies: 750 per hour per account for posts and reels; on IG Live, 100 per second. — same source
- Conversations API: 2 calls per second per Page or account. — same source
- Messenger also has a rolling 24-hour cap: calls = 200 × number of Engaged Users. — same source
- High-volume protection: a Page sending more than 40 messages per second stops getting new Inbox messages. On Instagram, an account with more than 72,000 messages sent and received hits the same restriction. — same source
- The widely repeated claim that the IG DM limit is "200 per hour" comes from third parties and is disputed. It doesn't appear in Meta's rate-limit page — [Blotato](https://www.blotato.com/blog/instagram-dm-limits), [InstantDM](https://instantdm.com/blog/instagram-rate-limit-2026-5000-dms-per-hour).

**Permissions and login options**
- Instagram API with Instagram Login needs `instagram_business_basic` and `instagram_business_manage_messages` on a professional account, through `graph.instagram.com`. Serving accounts you don't own or manage requires **Advanced Access**. Webhooks: `messages`, `messaging_optins`, `messaging_postbacks`, `messaging_reactions`, `messaging_referrals`, `messaging_seen`. — [IG Messaging API](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api)
- The Instagram API with Instagram Login lets professional accounts onboard **without a Facebook Page**. Meta's blog post of 4 September 2024 called it "recently launched". **Change date:** the Instagram Basic Display API was switched off on 4 December 2024. — [Meta blog, 4 Sep 2024](https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api); [IG changelog](https://developers.facebook.com/docs/instagram-platform/changelog)
- The Facebook Login variant uses `instagram_manage_messages` plus `pages_*` scopes. The Messenger equivalent is `pages_messaging`. — [Private Replies permission table](https://developers.facebook.com/docs/instagram-platform/private-replies) (the Messenger scope name is from Meta docs generally; not separately fetched)

**AI and automation policy**
- Where the law requires it, automated chats must disclose that the user is talking to an automated service. Disclosure applies at the start of a thread, after a long pause, and when a chat moves from a human to automation. California and Germany are singled out. Meta recommends disclosure as best practice everywhere. — [Messenger policy overview](https://developers.facebook.com/docs/messenger-platform/policy/policy-overview)
- An "automated" bot must answer any user input within 30 seconds, or messaging may be limited after a 7-day grace period. Hybrid bots, which hand off to a human, are a recognized type and are configured in Page Settings → Advanced Messaging. No mandatory handoff protocol is stated. — same source

### Inferences
- Practical rule for an AI agent: the AI sends only inside the 24-hour window (7 days after a CTM or CTD ad). Anything later must be either a human using HUMAN_AGENT or a Messenger Utility or Marketing template. On Instagram there is no template route, so re-engagement after 24 hours is essentially closed to the AI.
- For Uzbek SMBs, the Instagram Login path is usually easier because many have no Facebook Page. It doesn't cover ads or Click-to-Direct attribution features that need the Facebook Login or Page path. That limit is reported by third parties ([Phyllo](https://www.getphyllo.com/post/instagram-api-guide)) and not verified in Meta docs.
- Comment → DM funnels must cap at one private reply per comment and stay under 750 per hour per account.
- Sensible default: disclose the bot ("AI yordamchi") at thread start and on human↔AI switches. Uzbekistan isn't named, but Meta recommends this everywhere.

### Gaps
- No Meta page fetched states a formal "Tech Provider" programme for Messenger or Instagram. "Tech Provider" is a WhatsApp concept. For IG and Messenger, a multi-tenant SaaS needs Business Verification and Advanced Access through App Review. I didn't verify the exact current App Review checklist for `instagram_business_manage_messages` or `pages_messaging`.
- I couldn't confirm the exact launch month of IG Login (usually cited as July 2024).
- The structure of the Instagram `messaging_referrals` payload (ad_id and similar fields) wasn't fetched.

## 2. WhatsApp Cloud API: pricing, templates, free windows, Tech Provider / Embedded Signup, Uzbekistan, AI-chatbot policy

### Takeaway
Since 1 July 2025, WhatsApp charges per delivered template message, by category and market. Free service messaging has been narrowing. **From 1 October 2026, service messages are charged beyond 1,000 free per number per month, and utility messages sent inside the 24-hour window are no longer free.** Since 15 January 2026, general-purpose AI assistants from "AI Providers" are barred except where law forces Meta to allow them. A business's own task-specific AI agent (sales, FAQ, orders) remains allowed. Since 1 July 2026, Meta also sells its own "Meta Business Agent" at token pricing. A SaaS onboards clients as a Tech Provider through Embedded Signup.

### Cited Findings
**Pricing (official page)**
- **1 July 2025:** per-message pricing takes effect. Each delivered message is charged by category and recipient market. User-to-business messages are free, and only delivered messages are charged. — [WhatsApp pricing](https://developers.facebook.com/docs/whatsapp/pricing)
- Categories: marketing, utility and authentication are template messages. **Service** messages are non-template and sent inside the 24-hour customer service window (CSW). **Meta Business Agent** messages are a separate category. — same
- **1 November 2024:** service conversations became free. **1 July 2025:** utility templates sent in an open CSW became free. — same
- **1 October 2026 (major change):** "Service messages become charged after the free tier. Utility messages sent in an open CSW become charged." The free tier is **1,000 service messages per month per business phone number**, starting from the 1,001st message, with no rollover. Governments and non-profits are exempt until 31 December 2027. — same
- Free entry point: when a user messages through a Click-to-WhatsApp ad and the business replies within the CSW, a window of **up to 7 days** opens. Marketing, utility, authentication and service messages are all free in it. — same. (Older third-party sources say 72 hours — [Zoho community](https://help.zoho.com/portal/en/community/topic/whatsapp-pricing-changes-pay-per-message-starting-july-1-2025?page=45); Meta's current page says up to 7 days.)
- **1 July 2026:** a new **Meta Business Agent** category at $2.00 per million tokens, covering AI processing and delivery. Meta puts typical messages at about 4–5 cents. Free tiers don't apply, and it is charged even in the free entry point window. — [WhatsApp pricing](https://developers.facebook.com/docs/whatsapp/pricing)
- Volume tiers apply to utility and authentication only. They are counted per market and category across the business portfolio and reset monthly. Prices change only on the first day of a quarter, with 1 month's notice for rate-card changes and 6 months for model changes. — same
- Other rate changes: 1 October 2025, 1 January 2026, 1 April 2026, 1 July 2026, and 1 October 2026 (40 rate updates, including marketing increases in 7 markets). — same

**AI policy**
- **15 January 2026 (for new users, from 15 October 2025):** the WhatsApp Business Solution terms limit "AI Providers" to offering general-purpose AI assistants only where Meta is legally required to permit it. — [Meta: AI Providers pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers); dates also in [respond.io](https://respond.io/blog/whatsapp-general-purpose-chatbots-ban) and [TechCrunch](https://techcrunch.com/2026/01/28/whatsapp-will-now-charge-ai-chatbots-to-operate-in-italy/)
- "AI Providers" are defined as providers and developers of AI or ML technologies offering services on the platform, such as LLMs and general-purpose assistants. The policy doesn't change pricing for "all other businesses". — [Meta AI Providers page](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers)
- Press and BSP reading: bots serving a specific business function (FAQ, orders, support) are unaffected. — [respond.io](https://respond.io/blog/whatsapp-chatbot-policy-2026); one commentator notes that Meta keeps discretion over what counts as "general-purpose" — [Dataslayer](https://www.dataslayer.ai/blog/meta-bans-general-purpose-ai-chatbots-on-whatsapp-business)
- **16 February 2026:** a per-message charge for AI Providers on non-template messages, applied only in markets where Meta must allow them. Italy was charged 16 February to 12 May 2026, Brazil from 11 March 2026, and the EU/EEA countries 11 March to 12 May 2026. Türkiye was added on 15 October 2026 at no charge. The CSW mechanics are unchanged. — [Meta AI Providers page](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers). Press reports $0.0691 per message (not seen on the Meta page) and regulator pushback in Italy and Brazil — [TechCrunch](https://techcrunch.com/2026/01/28/whatsapp-will-now-charge-ai-chatbots-to-operate-in-italy/)

**Tech Provider / Embedded Signup**
- Tech Providers must complete Business Verification and 2FA, then App Review, then Access Verification. Twilio says Access Verification takes about 5 business days. Verification takes 2–5 business days (Infobip) or up to 2–4 weeks (Twilio). — [Twilio Tech Provider program](https://twilio.com/docs/whatsapp/tech-provider-program), [Infobip](https://www.infobip.com/docs/whatsapp/tech-provider-program/setup-and-integration.md)
- Onboarding limit: up to 200 new customers in a rolling 7-day window after verification. Embedded Signup uses Facebook Login for Business. The app name must not contain Meta trademarks such as "WhatsApp". — [Twilio FAQ](https://www.twilio.com/docs/whatsapp/isv/tech-provider-program/faq); official entry point: [Become a Tech Provider](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers)

**Uzbekistan**
- An older Meta rate table lists Uzbekistan (+998) as its own entry. The layout makes it unclear whether it sits in "Rest of Central & Eastern Europe". — [deprecated Meta pricing page](https://developers.facebook.com/docs/whatsapp/pricing%20/). BSP list prices: marketing about $0.066 and utility/authentication about $0.0102 ([MSG91](https://msg91.com/pricing/whatsapp)). These are BSP prices, not Meta's.

### Inferences
- A business-specific AI sales agent (Cleanet-style: a carpet-washing shop answering its own customers) falls under "all other businesses", not "AI Providers". The SaaS must not expose an open-ended "ask me anything" assistant on WhatsApp.
- From 1 October 2026, a busy AI agent's free-form replies are no longer free beyond 1,000 per number per month. Cost models must count service messages at roughly the utility rate. Gupshup reports service pricing equal to utility pricing per country ([Gupshup changelog Oct 2026](https://partner-docs.gupshup.io/changelog/october-2026)), not verified on Meta's page.
- Click-to-WhatsApp ads give up to 7 days of free messaging, which is the cheapest acquisition path.

### Gaps
- I couldn't fetch Meta's current official per-message rate for Uzbekistan or its rate bucket.
- I found no source on Uzbek phone number eligibility. My understanding is that any number able to receive SMS or a voice call works, but this is unverified.
- I didn't fetch the template-category definitions or Meta's reclassification rules.

## 3. Telegram: Bot API limits, Business connected bots, payments

### Takeaway
A bot can't cold-message users; the user must start it. Free sends are about 30 messages per second overall, about 1 per second per chat, and 20 per minute in a group. Telegram Business lets a business connect one bot to its own personal account, so the bot answers on the business's behalf. Telegram's MTProto docs now say this does **not** require Premium, although the 2024 launch post tied Business features to Premium. Digital goods must be paid in Stars. Physical goods and services use payment providers.

### Cited Findings
- Rate limits: avoid more than 1 message per second per chat. Groups allow 20 per minute. Free bulk sending is capped at about 30 messages per second, and going over returns 429. — [Bots FAQ](https://core.telegram.org/bots/faq)
- Paid broadcasts, enabled in @BotFather, allow up to 1,000 messages per second. They cost 0.1 Star per message above the free 30 per second, and require at least 100,000 Stars and 100,000 monthly active users. — [Bots FAQ](https://core.telegram.org/bots/faq)
- Connected business bots: "Connecting a business bot does not require Telegram Premium." Only one business bot per account. The bot must have business mode set in BotFather; otherwise the error is `BOT_BUSINESS_MISSING`. The bot receives new, edited and deleted messages and acts through `invokeWithBusinessConnection` within the granted rights. The user can pause or disconnect individual chats. Changing settings generates a new connection_id. — [Connected business bots](https://core.telegram.org/api/bots/connected-business-bots)
- Telegram Business launched on 31 March 2024: "all Telegram Business features are available for free to Premium subscribers". The business chooses which chats the bot can access (for example, excluding contacts or limiting it to new chats), and bots can act as AI assistants. — [Telegram blog](https://telegram.org/blog/telegram-business). **Conflict:** the blog ties Business to Premium, while the MTProto docs say connecting a bot does not require Premium. The current docs are newer.
- Bot API added business connections in version 7.2. Updates: `business_connection`, `business_message`, `edited_business_message`, `deleted_business_messages`. — [Bot API](https://core.telegram.org/bots/api), [BotNews 7.2](https://t.me/s/BotNews/98). The latest version is Bot API 10.4 (9 November 2026). — [Bot API](https://core.telegram.org/bots/api)
- 24-hour rule for business bots: `BusinessBotRights.can_reply` — "the bot can send and edit messages in the private chats that had incoming messages in the last 24 hours". Bot API 9.0 replaced the old `BusinessConnection.can_reply` with rights. — [aiogram docs mirroring the Bot API](https://docs.aiogram.dev/en/latest/api/types/business_bot_rights.html), [python-telegram-bot](https://docs.python-telegram-bot.org/en/v22.1/telegram.businessconnection.html) (third-party mirrors; I didn't read the official text directly)
- Payments: digital goods are paid in Telegram Stars, bought through Apple or Google in-app purchases or PremiumBot. "Purchases of physical products stay exactly the same – using any of Telegram's supported payment providers." — [Telegram Stars blog](https://telegram.org/blog/telegram-stars)

### Inferences
- Laundry or carpet washing is a physical service, so a regular invoice through a provider, or an external Click/Payme link (as Cleanet does today), is fine. Stars aren't needed.
- Telegram Business is the only Telegram way to let AI answer from the business's own @account. It works only in chats where the customer wrote within the last 24 hours, and there is one connected bot per account, so one SaaS bot per client account.

### Gaps
- I couldn't confirm whether Click or Payme are Telegram payment providers in Uzbekistan.
- I didn't research Telegram Ads (minimum budgets, targeting bots).
- I didn't fetch the official Bot API text for BusinessBotRights; the page is too large and the fetch was truncated.

## 4. Click-to-message ads and referral data for attribution

### Takeaway
All three Meta channels carry ad referral data into webhooks. WhatsApp sends a `referral` object with the ad id and a click id. Instagram and Messenger use the `messaging_referrals` webhook. Ad-started chats get longer free or open windows (up to 7 days).

### Cited Findings
- WhatsApp message webhook `referral`: `source_url`, `source_id` (the ad), `source_type` = "ad", `body`, `headline`, `ctwa_clid` (click id for Conversions API). `ctwa_clid` is omitted for WhatsApp Status ads. — [WA webhook reference (text)](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/text); `ctwa_clid` is sometimes missing in practice — [Meta dev community thread](https://developers.secure.facebook.com/community/threads/455417233509676/)
- Click-to-WhatsApp ads open a free entry point window of up to 7 days. — [WhatsApp pricing](https://developers.facebook.com/docs/whatsapp/pricing)
- Click-to-Messenger and Click-to-Direct ads extend the standard window to up to 7 days. — [Messenger policy](https://developers.facebook.com/docs/messenger-platform/policy/policy-overview), [IG Messaging API](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api)
- The Instagram webhook subscription list includes `messaging_referrals`. — [IG Messaging API](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api)

### Inferences
- Store `source_id` and `ctwa_clid` (or the IG/Messenger referral ad_id) on the lead record, so the CRM can report ad → lead → order and send conversions back through the Conversions API.

### Gaps
- I didn't fetch the IG/Messenger referral payload fields, so it is unconfirmed whether ad_id and ads_context_data are present under Instagram Login.
