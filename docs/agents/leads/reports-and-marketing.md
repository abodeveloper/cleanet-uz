# Lead results, funnel, winback and marketing attribution

Applies to: `backend/src/modules/reports/reports.service.ts`, `backend/src/modules/reports/reports.controller.ts`, `backend/src/modules/marketing/**`, `backend/src/entities/marketing-campaign.entity.ts`, `backend/src/entities/marketing-spend.entity.ts`, `backend/src/entities/marketing-visit.entity.ts`, `backend/src/entities/customer.entity.ts`, `backend/src/modules/ai-assistant/health/lead-health-rules.ts`, `backend/src/modules/ai-assistant/tools/assistant-lead-results.ts`, `frontend/src/pages/CustomerResultsPage.tsx`, `frontend/src/pages/LeadOperatorPage.tsx`, `frontend/src/pages/reports/MarketingPage.tsx`, `frontend/src/components/customer-results/**`, `frontend/src/components/customers/WinbackPanel.tsx`, `frontend/src/modules/follow-ups/contact-channels.ts`
Guard specs: `backend/src/modules/reports/lead-funnel.int.spec.ts`, `backend/src/modules/ai-assistant/health/lead-health-rules.spec.ts`, `backend/src/modules/marketing/marketing.int.spec.ts`, `frontend/src/modules/follow-ups/contact-channels.spec.ts`, `backend/src/modules/meta/instagram-inbox.int.spec.ts`
Last verified: 2027-01-01

Read before changing the «Murojaatlar bo'yicha» page, the lead funnel, winback, the AI lead findings, the
«Reklama» page, the channel/source model, or revenue attribution. Lead mechanics:
[request-lifecycle.md](request-lifecycle.md). Customer stages: [people-and-stages.md](people-and-stages.md).

## «Hisobotlar → Murojaatlar bo'yicha» and the lead funnel

Called «Natijalar» until 2026-12-23 (owner: "results of what?"); the route did not change. Customer
ratings are NOT on this page: it counted bot ratings only while «Baholar bo'yicha» counts bot and
calls, so two pages showed two numbers. The API still returns `ratings` for the AI tool, labelled as bot ratings.

Page `/customer-results` (`CustomerResultsPage`; `GET /reports/lead-results` → `getLeadResults`;
the funnel `leadFunnelFor` is the SAME count). Owner and manager. The old
«Hisobotlar → Mijozlar» (`/reports/customers`) redirects to `/customer-results` and its page is
gone (there is no `LeadFunnelSection` any more); debt lives in «Moliya → Qarzdorlar». The
funnel endpoint `GET /reports/lead-funnel` remains. Durations over a day are written with days.
Guard: `reports/lead-funnel.int.spec.ts`.

**Funnel rules:** a summary sentence first, then the source table (keldi / gaplashildi / buyurtma /
yo'qotildi / ochiq / birinchi javob — median); NEW and RETURNED people are SEPARATE (a regular
customer would inflate conversion); loss reasons; operators. «Soxta» is never counted;
`call`/`outreach` leads do not enter response speed. `not_order` («Boshqa masala») is excluded from
sales entirely — funnel, conversion, speed, analysis findings and the «Bosqichlar» columns drop
it; «Murojaatlar bo'yicha» shows it on its own row (`otherMatters`). The old «Sotuvga aylanish» card (from the
call log) was removed: the percentage exists only in the funnel.

**The owner's six questions** — each section opens with a summary:
1. Period (against the previous equal period; a plan lead — `outreach` — is not "keldi").
2. Funnel (new / returned).
3. Channels (sum of orders opened from those leads).
4. Loss reasons (`LOSS_REASON_SQL`: declined, cancelled and `silent` — closed after the set days of silence in a chat).
5. Response speed (≤ 5 / 5–30 / 30+ minutes → order percent).
6. Operators (taken, talked, ordered, first answer, MISSED callbacks — no result within 1 hour of
   the agreed time and no human reply in the chat) · returns of new customers · winback result.

**A small gap is not a verdict** (2026-12-23, `modules/reports/lead-verdicts.ts`): «tez javob …» and «eng yaxshi natija»
need `VERDICT_MIN_SAMPLE` leads on each side and `VERDICT_CLEAR_GAP` points; otherwise the page says there is no clear
difference. Before, 40% against 39% read «1 baravar ko'p buyurtma». The chat tool gets the same limits.
The operator page counts late replies and missed callbacks in full; only the LIST stops at 30.

Since 2026-11-22 (sketch on the «Mijozlar natijalari» canvas): 4 top numbers with a daily
`Sparkline` (lead, conversion, revenue from leads — `revenue`, first answer — `daily`); the weekly
chart «Hafta bo'yicha» (last 12 weeks — `weekly`, independent of the period, `WeeklyLeadsChart`);
«Yangi mijozlar qaytyaptimi?» (`cohorts`: month of first order → second order in 30/90/180 days;
a cell whose time has not come is `null`; a month with < 5 customers shows a count, not a
percent); «Qaytarish ishi foyda beryaptimi?» (`lapsed`: not returned · planned · talked ·
returned · revenue — from leads marked `winback`).

The WINBACK LIST is NOT in the report (owner: "hisobotga ish tugmalari qo'yish noto'g'ri") — it is
in «Mijozlar → Yo'qotilgan».

**Operator page** — a row click opens `/customer-results/operators/:userId` (`LeadOperatorPage`,
`GET /reports/lead-results/operator/:userId` → `getLeadOperatorResults`): the numbers share ONE
definition with the «Murojaatlar bo'yicha» table (owner = `owner_id`; talked/order/revenue =
`first_contact_by_id`), the team average, weekly response speed, reasons, the list of late replies /
missed callbacks (`MISSED_CALLBACK_SQL` — one query with «Murojaatlar bo'yicha»).

## The operator's own page: «Natijalarim»

Owner, 2026-12-23: operators saw nothing about themselves. Mockups `docs/mockups/2026-12-23-operator-*.png`; the page is
`frontend/src/pages/me/OperatorResults.tsx` (operator and manager, `/my-work`), the short form is «Bugungi ishim» on the
operator home (`OperatorHome`, [inbox-workspace.md](inbox-workspace.md#the-operators-home-is-the-work)).

- `GET /reports/me/lead-results` → `getMyLeadResults`: the SAME definition as the owner's operator page
  (`leadOperatorKpi`), plus the previous period. The page used to take conversion from the call log, so a person with 52
  leads read «—».
- **No colleague names, only the team average**; with one operator there is no team (`null`), otherwise they would be
  compared with themselves. The list of late replies stays on the owner's page.
- Words are pure (`modules/reports/my-lead-verdict.ts`): under `VERDICT_MIN_SAMPLE` leads no verdict; faster / slower only
  from 5 minutes AND 20%.
- **Results only** (2026-12-26): the to-do list («Hozir qilish kerak») moved to the operator home — nobody looks for work in a
  report.
- `inboxCounts` counts OPEN leads only in its WHERE: without it the heavy waiting / AI subqueries ran for every closed lead
  and the inbox answered in over a second.

## AI knows the same numbers

(2026-11-21.) Tool `lead_results` (owner, manager; text is pure — `tools/assistant-lead-results.ts`,
built from `getLeadResults`, so chat and page show one number); fallback keywords
`LEAD_RESULTS_QUESTION`. Four findings in «Tahlil» (area `customers`; pure rule
`health/lead-health-rules.ts`):
- `lead_conversion` — 10+ points drop with ≥ 15 outcome-recorded leads;
- `lead_response` — ≥ 8 leads in 14 days, first answer ≥ 1 hour or ≥ 20 minutes and 1.5× slower;
- `missed_callbacks` — ≥ 2 in 7 days;
- `loss_reason` — one reason ≥ 5 and 2×.
Drill-down is `lead_results`. `customer_queues` now counts ONLY customers really waiting for an
answer (`inboxWaitingSql`), text without a channel («N ta murojaat 2 soatdan ko'p javob kutmoqda»). Guards: `lead-health-rules.spec.ts`, `lead-funnel.int.spec.ts`. Other assistant tools
and findings: `docs/agents/ai-assistant/analytics-insights.md`.

## Winback — «Mijozlar → Yo'qotilgan»

(2026-11-22, `WinbackPanel`, `GET /order-requests/winback` → `winbackList`.) With the «Yo'qotilgan»
chip selected, a winback list replaces the plain table: rhythm («har 3 oyda»), how late, total,
winback state (`none` · `planned`/`open` · `talked` · `declined`, from the last-180-day winback
lead), a summary sentence, and returned in 30 days (`winbackReturned`). The chip count and the list
come from ONE rule — `lapsedForStage` (`lapsedByRhythm` + silent over 1.5 years). Marking several
and planning at once — `POST /order-requests/plan-calls` (`planCallsFor`, ≤ 200; owner/manager
choose the owner, an operator only themselves): each gets a `winback = true` plan lead (migration
`1793580000000`), or the open one if it exists. The «Murojaatlar bo'yicha» winback result counts from THIS mark.

## Channel and source are SEPARATE
- Source section name: «Kanal va manba» (channel and source). A customer with an order is not labelled «reklama olib keldi» («the ad brought them») — an ad is written to a person only when they have no order yet.

(2026-11-20, agreed with the owner; project «Cleanet mijoz oqimi».) Migration `1793550000000`.
- **CHANNEL** — HOW the person made contact this time (`CONTACT_CHANNELS`: call, walked in,
  Telegram, Instagram, WhatsApp, other), on the lead; when an operator writes it,
  `customer_order_requests.channel` (only on a NEW lead — an open bot lead's channel does not
  change); when the system opens, from `source`. WhatsApp is not pickable in the form
  (`PICKABLE_CONTACT_CHANNELS`). Funnel row = `requestChannelSql`.
- **SOURCE** — "where did you hear about us": only on the person, only asked for a NEW person, no
  default (before, «Instagram» sat in the form and spoiled marketing); has «Bilmayman»
  (`CustomerSource.UNKNOWN`); `customers.source_asked_at` is when it was asked — the report calls
  customers whose source was not asked "unreliable" («ishonchsiz»).
- Orders and revenue in the marketing report are BY PERSON (`customers.campaign_id` + first order
  in the period, revenue over 90 days — `CAMPAIGN_REVENUE_DAYS`), NOT by lead chain.
- **`orders.customer_source`** — a copy of `customers.source` at the moment the order opened (the
  card's source is edited later). Any new order-creating path fills it too (split — from the parent
  order). Old orders got the customer's current source in the migration. Not read by any report as
  of 2026-11-30 — history for the channel dictionary (stage 1).
- Guard for the channel list: `contact-channels.spec.ts`.

## Marketing attribution — «mijoz qaysi reklamadan keldi?»

(2026-11-19, agreed with the owner; `modules/marketing`; page «Marketing → Reklama»
`/reports/marketing`; view — owner and manager, write — owner only.) A campaign
(`marketing_campaigns`) = name, channel (Instagram / Telegram / Facebook / flyer / other), a bot
link mark and an optional ad phone number. Two paths, neither needs Meta verification:
- **Bot link** `t.me/<bot>?start=c_<code>` (with QR; the Instagram ad's «Saytga o'tish» address,
  a flyer). `/start c_…` records a visit in `marketing_visits` (chat × campaign once, `last_at`);
  the next lead (30 days, `CAMPAIGN_ATTRIBUTION_DAYS`) goes to the chat's LAST clicked campaign
  (`customer_order_requests.campaign_id`).
- **Ad phone number** — Zadarma `callee_number` equals it: the missed-call lead and an operator-
  written call (the person phoned that number within 3 hours — `campaignForRecentCall`). One number
  cannot be in two active campaigns, also checked when an ended one is turned back on; an ended campaign keeps its
  link and number working.

The campaign that FIRST brought a person is `customers.campaign_id`. ONE rule for the bot, calls and
Instagram — `creditAdPeople` (2027-01-01, owner): the person belongs to the campaign of their first ad
lead if that lead came before their first (not cancelled) order; the lead's own order does not block,
because an operator writes the outcome after opening the order. A person already in the base counts too.
It runs every minute (`joinPeopleTick`) and after linking an ad, so a lead attached to a person later is
also counted, and old rows are corrected by the same rule. Skipped: fake leads and an unconfirmed
«Shu odammi?». Rejected: each path writing it for itself — bot and calls wrote only to a NEW person,
Instagram to anyone without an order, so a known lead counted in «Murojaat» but ordered as
«reklamasiz». When two cards are merged the campaign comes from the card with the earlier first order
(`mergedCampaignId`). An already open lead also gets the campaign (bot chat, answered call, operator
outcome). Only for a person created by that contact the source also comes from the campaign channel
(«Qayerdan bildi» = campaign name); for a known person it stays what the operator asked. Linking
functions are PLAIN functions (`marketing-attribution.ts`) — bot and order-requests call them
without a module cycle. Spend (`marketing_spends`) is entered by hand from Meta by the owner and is
NOT written to the cash register; a future date is refused and deleting asks first (2027-01-01). Page: a summary first (leads, new customers, revenue, price of
one new customer) with a no-campaign row; table: people who started the bot («Botga kirganlar», not link clicks — Telegram does not report those),
leads, new customers, order total (90 days, not money received), spend, price per new customer — BY PERSON since 2026-11-20 (the channel/source section above);
«⋯» — link and QR, spend, edit, finish. Migration `1793410000000`. Guards:
`marketing.int.spec.ts`, `missed-call-requests.int.spec.ts`, `operator-call-requests.int.spec.ts`,
`kabinet-signup.int.spec.ts`. The summary opens with ONE short fact (new customers), facts follow in plain text; the
channel has a small coloured mark (`CHANNEL_MARK`), the badge itself stays grey. On phone the table is cards (`phone="cards"`), not a sideways scroll.

**Instagram ad referral** (2026-11-20, stage 4). A «Xabar yozish» (Click to Direct) ad sends Meta
`message.referral` (`ad_id`, optional `ref`) in the first message — within the `messages`
subscription, no extra field. `parseInstagramMessages` → `adId`/`adRef`, on the lead
`customer_order_requests.ad_id`; the campaign by `campaignForAd`: the ID is in the campaign's
`marketing_campaigns.meta_ad_ids`, or `ref` = the campaign mark (`c_<code>` / `<code>`). An
unrecognized ad is NOT guessed: «Reklama» shows `UnlinkedAdsCard`, the owner links it once
(`POST /marketing/campaigns/:id/ads`) — earlier leads and the NEW people they brought join that
campaign too. A wrong link is undone with «Ajratish» in «Havola va QR» (`unlinkAd`): its leads return to
`UnlinkedAdsCard`, people leave too unless another lead or a bot visit of that campaign supports them. A campaign is written to a person only if they have no order (an old customer must
not become "brought by an ad"). Migration `1793560000000`. Guard: `instagram-inbox.int.spec.ts`
(«referral»). Direct writers without a referral are linked to no campaign — resolved by this
referral path, no Meta connection stage needed. Scope decisions (target analysis, WhatsApp):
[ADR 0008 E](../../decisions/0008-leads-notifications.md#e-marketing-and-instagram-scope).
