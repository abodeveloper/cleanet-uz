# Platform (super admin), company lifecycle, file upload

Applies to: `backend/src/modules/companies/**`, `backend/src/modules/platform-dashboard/**`, `backend/src/common/services/platform-tenant.service.ts`, `backend/src/common/subscription/customer-channels.ts`, `backend/src/common/entitlements/**`, `backend/src/modules/entitlements/**`, `backend/src/common/services/company-features.service.ts`, `backend/src/entities/company-plan.entity.ts`, `frontend/src/modules/entitlements/**`, `backend/src/common/services/audit-retention.service.ts`, `backend/src/modules/uploads/**`, `backend/src/modules/seed/**`, `frontend/src/pages/platform/**`
Guard specs: `backend/src/common/entitlements/company-entitlements.spec.ts`, `backend/src/common/entitlements/company-entitlements-parity.spec.ts`, `backend/src/modules/entitlements/company-entitlements.int.spec.ts`, `backend/src/common/subscription/customer-channels.spec.ts`, `backend/src/modules/companies/company-update-status.spec.ts`, `backend/src/modules/telegram-bot/telegram-webhook-access.spec.ts`, `backend/src/modules/companies/company-purge-order.spec.ts`, `backend/src/modules/companies/company-purge.int.spec.ts`, `backend/src/modules/companies/company-lifecycle.spec.ts`, `backend/src/modules/platform-dashboard/platform-portfolio.spec.ts`, `backend/src/modules/users/user-role-guard.spec.ts`, `backend/src/common/services/audit-retention.spec.ts`, `backend/src/modules/uploads/upload-context.spec.ts`, `backend/src/modules/uploads/upload-security.spec.ts`, `backend/src/config/app-headers.spec.ts`
Last verified: 2026-12-25

New decisions and rules for this area go in THIS file, not in `AGENTS.md`.
Rationale ("why") for most rules: [ADR 0010](../decisions/0010-auth-ui-platform.md).
The service catalog and the order-address block live in
[orders/intake-and-list.md](orders/intake-and-list.md).

## Demo avatars: drawn, NOT photos

Demo-company employees get a profile picture DRAWN by `modules/seed/demo-avatars.ts`
(an SVG derived from the name, identical on every run), written to
`/uploads/demo-avatars`. Real people's photos are never used. The seed
(`seedDemoAvatars`) fills only employees WITHOUT a picture: a hand-uploaded picture
is not replaced, the owner is not touched. For an existing database:
`npm run db:seed-avatars` (paid/production-touching `db:seed-*` rules: `AGENTS.md`).
This is NOT a face template: a real face for face login and attendance is enrolled
separately (see [auth.md](auth.md)).

## File upload: the user comes from the REQUEST

Multer callbacks (`destination`, `filename`, `fileFilter`) run from the file-stream
event, where `TenantContext` (AsyncLocalStorage) may be invisible: if the request
body arrives AFTER the headers (behind a proxy, i.e. always on the server) the
context is empty. Inside a callback take who is uploading from `req.user`
(`uploads.controller.ts` → `uploader(req)`); inside the handler the context works as
usual. Why: [ADR 0010](../decisions/0010-auth-ui-platform.md#upload-tenant-context).
Guard: `upload-context.spec.ts`.

## Uploaded files are untrusted (2026-12-25)

`/uploads` is served on the SAME origin as the staff app, whose token is in
`localStorage`. Any employee could upload an SVG with a script as a receipt; the
owner opening the link gave their token away (proven locally). So:
- Staff photos (`evidence`, `avatar`) are never stored as `.svg`
  (`buildPhotoFilename`). The sender picks both `mimetype` and the file name, and
  Express derives the served type from the extension, so the extension decides.
- Every `/uploads` response carries `UPLOADS_CSP` with `sandbox`
  (`setUploadHeaders`): it also covers files uploaded earlier and SVG logos.
  Rejected: turning SVG logos into PNG (the server lacks the company's fonts).
- A photo address in a request body is `@IsUploadPath()`, never a bare `@IsString()`:
  an outside address behind «Chek» led the owner to a fake login page.
- `/api/docs` is off when `NODE_ENV=production`.

Guard: `upload-security.spec.ts`.

## Who may show the app in a frame (2026-12-25)

`deploy/Caddyfile` sends the app's security headers. `frame-ancestors`: the staff
app only inside itself; the customer cabinet (`/tg/*`, `/c/*`) also inside Telegram,
because Telegram Web opens the Mini App in an iframe. Rejected: `X-Frame-Options`
for the whole domain, it cannot allow Telegram and would break the Mini App.
Caddy reads the file only when its container is recreated, and `docker compose up`
does not do that for a changed `deploy/Caddyfile`: PR 430 deployed green while the
headers stayed off. `deploy/ci-deploy.sh` now compares the file inside the container
and recreates it only when they differ. Rejected: recreating on every deploy (the site
drops for a few seconds each time). Still check the live headers after a change. Guard: `app-headers.spec.ts`.

## Platform (super admin) rules

**The platform's own company is NOT a customer.** A super admin is also attached to
one company (`users.company_id` is mandatory) but it is not a SaaS customer: it is
excluded from the list, statistics, MRR and trends, and archiving/deleting it is
forbidden outright (the super admin account would vanish with it). The marker is NOT
a column: **the company a super admin belongs to IS the platform's**:
`common/services/platform-tenant.service.ts` (`applyCustomerScope` / `isPlatform`).
A new "per customer" («mijozlar bo'yicha») query must add this scope.

**`super_admin` cannot be granted from inside a company.** The role list is locked by
`COMPANY_ASSIGNABLE_ROLES` (derived from the enum); otherwise a company owner could
grant themselves platform rights. Guard: `user-role-guard.spec.ts`.

**Platform dashboard numbers come from ONE pure function.** `platform-portfolio.ts`
(`buildPortfolio`): cards, the pie chart and the work queue all come from it and are
counted by the COMPUTED state (`resolveSubscription`), not by raw
`subscription_status`. A new metric goes into that function; do not write a separate
`COUNT(*)` (that once put "4 active" («4 faol») and "3 active" («3 faol») side by side on one screen).

**A company without an owner is a dead company.** Nobody can log in or fix it from
inside, so assigning an owner and resetting the password happen ONLY on the platform:
`POST /companies/:id/admins`, `POST /companies/:id/admins/reset-password`. The
dashboard has a separate card and the `/companies?admin=none` filter.

**Deleting a company: in dependency ORDER, in ONE transaction.** Tenant tables have
`RESTRICT` links (`orders → customers`, `order_items → services`,
`money_transfers → money_places`), so the purge order is computed from the schema:
`company-purge-order.ts` → `orderTablesForPurge` (children before parents). The audit
record is written INSIDE the transaction (before, the order was random: a company with orders did not delete at all, yet the journal kept an «o'chirildi» — «deleted» — entry). «Bo'sh korxona» ("Empty company") is wider than "no orders":
a company with no orders but a money trail (`OTHER_BUSINESS_TABLES`: cash transfers,
payroll, subscription payments, SMS balance entries …) is not deleted at once. Adding
a new `RESTRICT` link needs nothing; adding a new MONEY table means adding it to that
list (the code list is the ground truth, this doc is not a copy). Guard:
`company-purge.int.spec.ts` (a real database; a mock does not see this bug): run it
yourself, CI does not.

**Demo company: `companies.is_demo`.** A company opened for showing/testing collects
orders and payments but is not a real customer; without the flag, deleting it needs
365 days in the archive. The flag is set when opening the company or later on the
company page («Demo deb belgilash»). Its ONLY effect: `isPurgeEligible` lets it
through at once (name confirmation is still asked). Safeguard is the subscription
payment: a company that has paid cannot be flagged (`assertCanBeDemo`), and if it
pays after being flagged, the flag loses force (`hasPaidInvoice`). It does NOT affect
platform statistics: demo companies are still counted in the numbers.

**The owner's phone is canonicalised on the server** (`+998XXXXXXXXX`,
`common/utils/login-phone.util.ts`): login searches for the exact string, so a
differently written number would become a second user. Company creation also goes
to the audit log (`note: 'create'`).

**Audit retention is of two kinds.** `domain_audit_logs` used to be purged only by
`companies.audit_retention_days`, so a CUSTOMER could shorten it and delete the
platform's payment/subscription evidence. Now «platforma dalili» ("platform evidence")
(`entity_type = 'subscription'` OR `actor_role = 'super_admin'`) is governed by
`platform_settings.platform_audit_retention_days`, **default 0 = forever**. A
company's own settings history keeps its own term. Guard: `audit-retention.spec.ts`.

**Customer channels obey the subscription too (2026-12-04).** `CompanySubscriptionGuard`
sees only STAFF HTTP requests; the customer Telegram bot webhook, Kabinet, Instagram AI,
customer SMS, promo SMS and the weekly AI brief have no staff session, so an expired, suspended
or even archived company kept taking orders and spending the platform's AI money. One rule now:
`customerChannelAccess` (`common/subscription/customer-channels.ts`), read through
`CompanyAccessService.customerChannels` (the platform's own company is always open):
- `FULL` — everything.
- `READ_ONLY` (expired, suspended) — work already started goes on: the bot answers, the Kabinet
  shows orders, service SMS and login codes go out. NEW work is closed: order requests
  (`withCustomerChannels` turns `ordering` and bot AI off in `settingsFor` and the Kabinet), every
  model call (`resolveLlmConfig` → `AiDisabledException('subscription')`), promo SMS (the campaign is
  cancelled with `subscription`).
- `BLOCKED` (archived, cancelled) — silent: the company webhook answers 200 and drops the update, the
  Kabinet token and guest token get 401 (`session`/`webBoot` 404), `CustomerSmsService.claim` sends
  nothing.
A new customer-facing entry point (webhook, cron, public endpoint) must ask `customerChannels`.
Rejected: writing the owner's switches off when the subscription ends (the choice would be lost on
renewal; state is computed, not written. `sms_allowed` still writes `customer_sms_enabled` off ON PURPOSE — SMS must not resume by itself when permission returns; changing that is an open owner decision, [ADR 0011](../decisions/0011-company-entitlements.md#open-owner-decision));
holding a promo campaign until payment (a suspended owner cannot cancel it, and a stale promo
would go out late). Instagram messages are still STORED for a closed company (no cost; they are
there if it returns).

**Company entitlements: one view of what works and why not (2026-12-04).** `resolveEntitlements`
(`common/entitlements/company-entitlements.ts`) gives, per feature of `COMPANY_FEATURES`,
`active`, the first blocking reason (`ENTITLEMENT_REASONS`) and whether the owner can fix it.
It never copies a gate: the gates and the resolver share `smsOffReason`, `aiBlockReason`
(`common/entitlements/feature-rules.ts`) and `customerChannelAccess`; a new gate rule goes into
those pure functions, and `company-entitlements-parity.spec.ts` proves the view equals the gate.
Read: `GET /entitlements/me` (owner), `GET /entitlements/companies/:id` (super admin);
`CompanyEntitlementsService` gathers the input with its own cheap reads in its own module (wiring
SMS/face/Meta services in would make a module cycle).

**Company page (`CompanyDetailPage`, 2026-12-05, owner: the page was «tarqoq» — the plan and fee
sat in two tabs, grace days in two, bot/telephony status in two with different words, staff count
in two).** Rule: every fact has ONE home. Header (`DetailHeader`, the shared detail template): name,
subscription status; under it `CompanyInfoTiles` — four equal tiles: phones, sign-up date, address (the plan lives in the tabs), each its own
tile with a coloured icon (2026-12-05, owner: one run-on grey line was «ketma-ket», «hammasi bir xil
oq va qora»; rejected: keeping the line and only adding icons — which number is the customer line
still had to be guessed). Colour marks the kind of fact, not its state. «Imkoniyatlar» is a verdict
card (count + one bar segment per feature in its status colour, with a legend of status → count),
then one card per feature group with its own on/total count, in two masonry columns with «Chegaralar»
last. A row shows its source only when it differs from the plan («Qo'shimcha», «Olib qo'yilgan») —
«Tarifda» on every row was noise. Under it «Diqqat» (`CompanyAttention`) — only when
something needs the super admin: the server's `alerts`, no head, face login locking the head out;
each row carries its fix. Tabs keep their URL keys (`?tab=subscription` is linked from the dashboard):
«Umumiy» (`CompanySummaryTab`: subscription verdict + plan/fee/last payment, activity, head, team), «Obuna va to'lovlar» (terms incl. the
plan and its change, time, payments), «Imkoniyatlar» (also the only home of connected services' state).
The monthly fee is edited only in «Obuna shartlari» → «Tahrirlash»; `ChangePlanDialog` only states
what happens to it (same or price-less plan — kept; another plan with a price — becomes that price) and
sends it explicitly (2026-12-05: its fee input was prefilled from the plan price, so a price-less plan
left it empty and «Saqlash» wiped the agreed fee; rejected: keeping a second fee input there).
The «Korxona sozlamalari» tab was removed (2026-12-05, owner: «kerakmi?», and it showed only part of the
owner's settings — a hidden setting looked absent; rejected: copying every owner setting there, which
would need a second home for each new setting). Its owner-settings change log first moved to «Umumiy», then was
removed too (2026-12-05, owner: «kerakmi?»): the super admin cannot change those settings, and bot
settings rows showed raw `[object Object]`; the owner keeps the log in their own audit page. An old
`?tab=settings` link opens «Umumiy». Rejected: the big hero card that repeated the title and
a «Holat» tab holding only two services and the role list.
Every action that changes the company's state (unlimited, suspend, export, demo, cancel, archive,
delete) is in the header «Amallar» menu (`CompanyActionsMenu`), each with its one-line consequence
and a confirm dialog; delete is always listed and its dialog says why when it is blocked.
«Imkoniyatlar»: one feature list (a row Cleanet must fix carries its fix button in the row — the
separate «attention» card repeated those rows) and «Chegaralar» (`CompanyLimitsSection`): AI and SMS
as one plain-words line each, editing in a side sheet (`CompanyAiCard` / `CompanySmsCard`; the big cards
stretched the tab to ~3 800 px). The SMS sheet (2026-12-05, owner-approved mock-up) is ONE place: a
verdict line + permission, «Shartlar» read-only with an edit dialog (free SMS: plan / own number /
unlimited / none = `at_cost` — the old «Tannarxda» switch; markup common or own), «Bu oy», ONE balance line linking to
«Obuna va to'lovlar», the SMS name, the company's own choices. The SMS balance itself (hand top-up in a
dialog, unconfirmed Click payments, the history table) is a section of «Obuna va to'lovlar» next to the
invoices (`CompanySmsBalanceSection`) — owner's decision 2026-12-05: money and payment history do not
belong in a settings sheet (rejected: the balance inside the SMS sheet, #130 — it grew with every
top-up). «Korxona sozlamalari» shows the owner's settings as name — value rows and the last five
changes (rest behind a button); grace days live only in «Obuna va to'lovlar». Restore
from archive and resume a cancelled contract stay in «Obuna va to'lovlar» as that state's main button.

**Plans (2026-12-04, phase 2).** A plan is a row of `company_plans` (`CompanyPlan`: name, monthly
price, `features`); a company points to one through `companies.plan_code` (FK, migration
`1794200000000`, every existing company → «basic»/«Asosiy» with every feature, so nothing changed
on deploy). The super admin edits plans in «Tariflar va obuna → Tariflar» (`PlatformPlansTab`: one card
per plan with a plain-words summary, editing in a side sheet that saves features, name, price and
limits together with one «Saqlash» — 2026-12-05, owner; rejected: the feature × plan tick table
where every tick saved at once to every company on the plan, read like a spreadsheet). The card says the verdict first: who uses it, the price («Narx yo'q» when empty), included groups as one ✓ line, missing ones as «Kirmaydi», limits in words («oyiga 300 ta»). 2026-12-05, owner («dizayn yoqmayabdi»); rejected: struck-through groups, a dashed border for an unused plan, «qism» / «umumiy». Delete sits on the card (it used to hide at the bottom of the sheet and only for an empty plan, so the owner did not find it): a plan with companies is deleted with `moveTo` — `CompanyPlansService.remove` moves them in one transaction and keeps each company's monthly fee (rejected: taking the new plan's price, which would change money silently); the last plan is never deleted — server rejects it and the card has no delete button (owner, 2026-12-05; rejected: allowing it when the last plan is empty, which leaves no plan for a new company) and per company: change plan in «Obuna va to'lovlar» (`ChangePlanDialog`)

The plan sheet (2026-12-05, owner asked to review it) follows the card's order: name and price, then limits, then features. Each limit is a choice of «Hammaga bir xil · <value>» (`null`), «O'zi» with a number, or «Cheksiz» (`0`). Before, it was one field with an «empty = common, 0 = unlimited» hint that the owner did not read. A feature group has one switch with an `on/total` count; before, a green «Hammasini o'chirish» link read as a positive action. The footer shows how many things changed and how many companies they reach, and «Saqlash» stays off with no change. Rejected: collapsing groups, which would hide switches.

Plan integrity (2026-12-05, owner asked «tizim ishlamay qolishi mumkinmi?»):
- **Default plan.** A new company gets the plan marked «Yangi korxonalar shu tarifga tushadi» (`company_plans.is_default`, `CompanyFeaturesService.defaultPlanCode`). Only one plan has it (partial unique index), and that plan cannot be deleted. The mark moves by turning it on for another plan. Before, a new company took the DB default `'basic'`: once «Asosiy» was deleted, the FK blocked creating companies. Rejected: archiving plans instead of deleting them. It is the usual SaaS way, but delete-with-move (#134) already keeps companies safe, so it was not needed for this bug.
- **Feature requirements.** `FEATURE_REQUIRES` lists which feature needs which (`all` / `any`). `CompanyPlansService` rejects a plan with an unmet one (`FEATURE_REQUIRES` error code). In the sheet, turning a feature on adds its `all` needs, turning one off drops what can no longer work, and an unmet `any` shows a yellow line and blocks «Saqlash». The frontend copy is checked by `feature-requires.spec.ts`. Rejected: no check — nothing crashed, but a feature silently did nothing (bot AI without a bot, a Kabinet nobody can log in to). Per-company overrides (`setOverride`) are checked too (2026-12-06): `brokenByOverride` rejects a grant, revoke or restore that leaves a feature without its need, judged on plan + override (not on `active`). Only NEW breaks count, so a company that was already inconsistent can still be repaired. The company page greys out such an action and says what to turn on or off first (`overrideBreaks`). Rejected: cascading like the sheet — overrides are sticky, so a cascaded revoke would stay after the need came back. Not checked: `setCompanyPlan` and plan edits can still leave plan + overrides unmet.
- **The Kabinet comes with the bot** (`FEATURE_INCLUDES`, 2026-12-26, owner: «hammanikini kabinetga o'tkazgan ma'qul»): the bot opens its work in the Kabinet, so a plan with the bot always has it — added when a stored plan is read, no migration; its switch is locked in the plan sheet. The super admin can still take it from ONE company (`revoke`); its bot then shows the old menu. Rejected: a paid Kabinet beside a bot without it — two different bots for customers.
- Removing «Mijozlarga SMS» from a plan also stops Kabinet SMS login codes. This follows from the rule: the Kabinet then needs the bot. The owner's «codes never stop» decision is about quota and balance, not about plan contents.

**Plans and billing section** (2026-12-05, owner: «tariflarni sozlamalar ichiga qo'yganimiz qanchalik to'g'ri?»). The super admin menu has «Tariflar va obuna» (`/platform/billing`, `PlatformBillingPage`) with three tabs:
- «To'lovlar» — the old «Obuna to'lovlari» page, opened first because it is visited most: subscription payments only (`PlatformPaymentsTab` `kind="subscription"`). SMS balance top-ups were in the same list with a «Turi» filter from 2026-12-06; on 2026-12-07 the owner moved them out («SMS'dagi to'ldirishlar nega Tariflar va obuna ichida — alohida ishlayapmiz-ku»): they are the «To'ldirishlar» tab of «SMS xizmati» (`/platform/sms?tab=topups`, `kind="sms"`, method filter Click / «Qo'lda»). Same `PlatformPaymentsService` (`UNION ALL` of `subscription_invoices` and `sms_topups`, filtered by `kind`); an old `/platform/billing?kind=sms…` link redirects with its filters. SMS rows: only Click top-ups that reached Click (`external_prepare_id`) and hand top-ups — a «To'lash» click that never opened Click moved no money and expires by itself (`expireStale`). Rejected: one list for both (2026-12-06) — SMS money sat on the subscription page while SMS has its own section.
- «Tariflar» — `PlatformPlansTab`;
- «Qoidalar» — trial, warning, grace and auto-archive days (`PlatformSubscriptionRulesTab` `variant="subscription"`).

«Sozlamalar» keeps the technical keys plus «Ma'lumot saqlash» (`variant="data"`: archive purge queue, platform log retention). Old links (`/platform/payments`, `?tab=platform-plans`, `?tab=platform-rules`) redirect to the new section. Rejected: keeping plans in «Sozlamalar», next to Click, SMS and Telegram keys — a plan is a money decision, and one topic was split across three places.
(the monthly fee is prefilled from the plan price, editable), or in «Imkoniyatlar» an exception
`companies.entitlement_overrides` (`grant` beyond the plan / `revoke` from it; `withOverride` drops a
key equal to the plan). One pure rule `hasFeature` (`common/entitlements/plan-features.ts`),
read through the cached global `CompanyFeaturesService` (`has`, `assert`, `withPlan`; the
platform's own company and an unknown plan code are unrestricted). Every write goes to the
platform audit (`plan_create`, `plan_update`, `plan_delete`, `plan_change`,
`entitlement_override`). Gates:
- Runtime (Cleanet pays or the customer is served): AI per feature (`resolveLlmConfig(companyId,
  feature)` → `AiDisabledException('plan')`), the company bot webhook (`customer_bot`), bot ordering
  and bot AI (`withPlan` in `settingsFor` and the Kabinet), the Kabinet and its login codes,
  customer SMS (`policy` reports `not_allowed`), promo SMS (`CustomerSmsService.promoOff`).
- Switch-on only (`assert` with code `FEATURE_NOT_IN_PLAN`): face login, attendance, telephony,
  Click online, connecting Instagram, turning Instagram AI on. Already on stays on until the owner
  turns it off (`SWITCH_GATED` in the resolver shows it as working).
- The branding flags (`aiEnabled`, `botOrderingEnabled`, `botAiChatEnabled`) include the plan, so
  the owner's menu follows the server.
**Plan limits (2026-12-05, phase 3).** A plan also carries `company_plans.ai_monthly_usd` and
`sms_monthly_limit` (migration `1794300000000`; `null` = the platform value, 0 = unlimited; «Asosiy»
starts empty, so nothing changed on deploy). Order: the company's own value → the plan → the
platform, one pure rule `inheritLimit`; `CompanyFeaturesService.limits` reads the plan (cached with
the features). The check and every screen use the same answer: AI through
`CompanyAiSettingsService.control` (`monthlyUsd`, `monthlyUsdSource`; the «AI nazorat» month view
reads it per company too), SMS through `CustomerSmsService.policy` (`limitSource`, `planLimit` in
`overview`). An own AI key and `at_cost` SMS still mean no Cleanet limit — the plan does not change
that. The SMS plan value is the monthly FREE parts: once used, service SMS continue from the company SMS
balance (2026-12-05, [promo-and-balance](sms/promo-and-balance.md)). Since 2026-12-05 the per-person AI daily maximum is per plan too
(`company_plans.ai_daily_user_limit`, migration `1794400000000`; `control().dailyUser` /
`dailyUserSource`, and the owner's role-limit screen caps by the same number through
`personCeiling` → `control`). The super admin
sets plan limits in the «Chegaralar» section of the plan's sheet in «Tariflar va obuna → Tariflar»; company cards show «Tarifdan»
when the value comes from the plan.
- **Owner notes:** company settings tabs show `PlanFeatureNotice` («Tarifingizda yo'q») only for
  reason `plan` (`GET /entitlements/me`, owner only — every company settings tab is owner only).
  Customer SMS gets no note: a plan without it already reads as `not_allowed` («Cleanet yoqmagan»).
  The AI tab does get one — its own notice follows only the super admin switch.
A new feature: catalog entry (`COMPANY_FEATURES`) + rule in `resolveEntitlements` + a gate calling
`CompanyFeaturesService`. Why, rejected options and
next phases: [ADR 0011](../decisions/0011-company-entitlements.md).

**Subscription status changes only through `/subscriptions/*`** (`changeStatus`: freezes the
clock on suspend, restores `is_active` and notifies on resume). `PATCH /companies/:id` used to
accept `subscriptionStatus` and bypassed all of it; the field is gone from `UpdateCompanyDto`
(400 with `forbidNonWhitelisted`). Guard: `company-update-status.spec.ts`.

**Platform traces are shown at `/platform/audit`.** The in-company «Nazorat jurnali»
is tenant-scoped, so company open/archive/delete and subscription actions have their
own page. The `note` in the log is an internal code; the UI translates it through
`platformAudit.notes.*` (a new code needs its translation too).
