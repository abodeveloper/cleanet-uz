# 0010 — Auth, UI, platform and mobile decisions (journal)

- Date: 2026-11-30 (consolidated from `auth-security.md`, `conventions.md`, `platform.md`, `mobile.md`; each section carries its own agreement date where known)
- Status: accepted
- Decided by: project owner (agreed in sessions; "the user" below = the owner)

One section per decision. The RULE lives in the area doc
([auth.md](../agents/auth.md), [platform.md](../agents/platform.md),
[ui/components.md](../agents/ui/components.md), [ui/i18n-brand.md](../agents/ui/i18n-brand.md),
[mobile/AGENTS.md](../../mobile/AGENTS.md)); this file keeps the WHY and the rejected options.

## Face photo storage and attempt frames

**Context.** Face login was added so a stolen password alone is not enough. At first no
photo was kept at all, and login frames were not stored. The owner got only
«Yuz tasdiqlanmadi» and could not tell who tried, nor whether the right person (or a
wrong one) had been enrolled. Most rejections are the employee themselves, so one alert
per attempt buried real attacks. The camera inside the login card and modal was cramped
(circle shrank, steps/text/buttons overlapped); the owner called it «xunuk». The face
list lived inside the «Yuz orqali kirish» tab, so a company using only attendance was
sent to a switched-off feature's page ("very confusing, these are independent
features").

**Decision.**
- An employee without a face cannot log in: every un-enrolled account would be a hole.
- The photo never goes to `/uploads` (public). A downscaled copy of the enrolled frame
  (480 px) sits in the database so the owner can check; the user asked "there must be a
  way to see the enrolled photo", rightly.
- Security-rejected frames are stored (two frames, owner-only, 90 days); quality errors
  and successes are not.
- Attempts are a work queue: one incident per 15 minutes per account, auto-close only by
  hard fact, one alert per incident only when the challenge failed, owner decides
  «Xodimning o'zi» (data deleted at once) / «Begona odam» (kept 90 days).
- Risk level is a hint, never a verdict; there is deliberately no «probably the
  employee» label.
- Consent text is short on purpose (storage + photographing, no term/details), because
  the user said the details are not needed; a guard keeps it from hiding storage.
- The camera is a full-screen shell (`FaceScanScreen`) shared by login and enrollment.
- Enrollment lives in ONE place («Sozlamalar → Xodimlar yuzlari»), and a face opens where
  it is shown via `useStaffFace` (the interim variant had only a link to another tab;
  the user: "he wants to see the enrolled face right there").
- The staff list shows a face state only when the setting is ON, in the account column,
  with no separate «Yuz» column (table already too wide, most companies never use faces).

**Rejected alternatives.**
- Device-ID by IP/device for auto-close: workshop PCs and Wi-Fi are shared, a
  colleague's attack would be hidden.
- A «probably the employee» risk label: it calms the owner and lets the attack through.
- Face matching for liveness (`spoof`) failures: the on-screen picture IS the
  employee's face.
- Camera inside the login card: `fixed` inside a `transform` does not cover the viewport.
- A second copy of the face list in other tabs: consent, cache and alert rules diverge.
- A long consent text: rejected by the user.

**Consequences.** Biometric data has a 90-day limit and an immediate-delete path; a
failure in the incident service must not change the login response (guards
`face-attempts.spec.ts`, `face-login-flow.spec.ts`, `face-login.spec.ts`).

## Super admin face-login rescue

**Context.** If every owner of a company is locked out (face required, no face enrolled),
nobody inside can fix it. Previously the platform could do it only through the API and a
super admin could not rescue a locked company from the screen; the user ran into this in
testing.

**Decision.** The platform may only turn the setting OFF (`PATCH /companies/:id`,
`false`), shown as a warning and the «Yuz orqali kirishni o'chirish» button on the
company page; turning it on stays with the owner. Super admin is never face-checked.

**Rejected alternatives.** API-only rescue (not usable by a super admin from the screen).

**Consequences.** `companies.service.ts` handles the platform path; the setting cannot be
raised from the platform.

## Device sessions model

**Context.** Tokens were verified by signature only, so after a password change a second
device kept working until the 7-day expiry; the user reported "I'm not logged out of the
profile after a password change". Profile (name, avatar, company name) is cached by the
client with the token, so a new avatar on one device stayed old on another until next
login (found by the user). A first login used to raise a «new device» warning because no
previous login was found.

**Decision.** Every login is a `user_sessions` row with `sid` in the token; `JwtStrategy`
checks it per request. Closing a session also drops the cache, cuts SSE, deletes the push
token. Profile changes `announceProfile` a re-fetch event. `first_login_at` separates
the first login from a new device.

**Rejected alternatives.** "One account — one device" limit: the owner uses a computer
and a phone together, and an employee changing phones would be signed out for nothing;
several people on one login are visible in «Faol qurilmalar» and the owner signs them
out. If ever needed, "one web + one phone". Signature-only tokens: leaves stolen
sessions alive.

**Consequences.** Every password-changing path must call `sessions.revokeAll(...)`
(guard `session-revoke.spec.ts`); every token issue passes `sid`/`face`.

## Platform: own company, demo company, audit retention

**Context.** The super admin account lives inside a company, which easily got counted as
a customer or even archived (taking the account with it). Company deletion order was
accidental: a company with orders would not delete at all, while the log kept a
"deleted" record. A demo company accumulates orders/payments but must not wait 365 days
in the archive. A customer could shorten `audit_retention_days` and erase the platform's
payment evidence.

**Decision.** The company a super admin belongs to is the platform's (no column); purge
order is computed from the schema and runs in one transaction with the audit inside;
`companies.is_demo` only lets a company through `isPurgeEligible` immediately (name
confirmation still asked), unless it has paid; platform evidence has its own
`platform_audit_retention_days`, default 0 = forever.

**Rejected alternatives.** Retention governed only by the customer's
`audit_retention_days` (a customer could erase platform evidence); waiting 365 days in
the archive for demo companies.

**Consequences.** Demo companies are still counted in platform statistics for now. New
money tables must be added to `OTHER_BUSINESS_TABLES`; guarded by
`company-purge.int.spec.ts` (real database).

## Upload tenant context

**Context.** Multer callbacks run from the file-stream event where `TenantContext` may be
empty. On the server (behind a proxy the body arrives after headers) profile upload failed
with «Foydalanuvchi aniqlanmadi» and logo upload with «Korxona aniqlanmadi»; locally the
body came with the headers, so the bug was invisible.

**Decision.** Take the uploader from `req.user` inside callbacks (`uploader(req)`); the
context works inside the handler.

**Rejected alternatives.** Relying on `TenantContext` in callbacks (works only locally).

**Consequences.** Guard `upload-context.spec.ts`; reproduce this class of bug behind a proxy.

## UI patterns: callout, unsaved bar, detail page, hints, sections

**Context.** 30+ places hand-drew yellow/blue note blocks, each with its own padding,
corners and colour, so two kinds of warning sat side by side in one dialog. «Ish qoidalari»
had two kinds of saving: the dispatch card's button left other page changes unsaved and the
bottom button hid under 23 cards. «Orqaga» sat in five places on five pages. The bot
settings were one ~4 500 px column with the token card twice; 20+ work-rule cards were in
add-time order. Icon-only buttons used the browser `title` (late, unstyled); the user asked
why such buttons have no tooltip.

**Decision.** `InfoCallout` is the only note/warning (compact inside dialogs);
`UnsavedChangesBar` the only settings save; one `DetailPage` template (agreed
2026-11-28); `HintTooltip` for icon-only buttons (with `aria-label` kept); settings pages
split into topic sections («Ish qoidalari» five, «Mijoz boti» four, agreed 2026-11-17).

**Rejected alternatives.** Per-card save buttons; hand-written cards for detail sections;
`title`/`aria-label` alone; a price option in the bot («narx aytmasin, «Narxlar» ga
yo'naltirsin»): the prices are open in the bot anyway and the owner asked "why a choice?"
(2026-11-18).

**Consequences.** Guards `info-callout-usage.spec.ts`, `detail-page.spec.ts`; no guard for
`UnsavedChangesBar` and `HintTooltip`.

## Character style of scene illustrations

**Context.** Pictures looked the same everywhere ("one basket for all"; the user: expense
and cash must not look alike), chosen by page path rather than what the part shows (owner,
2026-11-22). The role card needed a character, not just items (user: "do not just place
elements, create a character"). Three samples were shown (2026-11-20).

**Decision.** Pictures are chosen by section and state in one pure file (`scene-rules.ts`);
the style is restrained semi-flat: no outline, soft shadow volume, human proportions,
clothing in one colour family plus one accent; loading shapes match the content (chat gets
chat bubbles).

**Rejected alternatives.** A thick outlined big-headed variant ("looks like a cartoon");
an outline-only variant (invisible on the dark/light-green card); items without a
character; a generic «Ma'lumot yuklanmoqda» in small panels.

**Consequences.** Guard `scene-rules.spec.ts`; every new section/pane picks a picture by
"what is MISSING or awaited here now?".

## Language, alphabet, font and the «№» sign

**Context.** The fifth locale `uz-New` («Özbek», O'RQ–1184, effective 2027-04-22) must not
double translation work. Staff work in different languages while the customer's paper is in
one. Plus Jakarta Sans has no Cyrillic: Russian text fell back to a system font and
Uzbek Cyrillic mixed two fonts in one word (18 of 24 glyphs). The brand name «Cleanet»
replaced an «ERP» name because the buyer is a workshop owner. The order sign: agreed
2026-11-16.

**Decision.** `uz-New` is derived from `uz-latn` (agreed 2026-11-18); print/label language
is a company setting `companies.print_locale` (2026-11-18); Inter for body, Jakarta only
for the logotype (2026-11-18); the mark is a nameless component (`BrandMark`) so a rename
does not touch it; order numbers are «№ 12» with a non-breaking space.

**Rejected alternatives.** A fifth locale file; staff-language printing; Jakarta on
translatable names; «#12» (kept only in SMS); «ERP» in the name.

**Consequences.** Guards `new-alphabet.spec.ts`, `print-locale.spec.ts`,
`order-no-sign.spec.ts`. Mobile importing the Inter root package would add 18 TTF (6 MB).

## Mobile development freeze

**Context.** The owner decided 2026-11-01: finish the WEB fully and build the system
correctly first, mobile later, not in parallel. An earlier rule "update web and mobile at
once" contradicted that. Mobile once had a short-ID scanner absent from web: one employee
worked differently on a phone.

**Decision.** No new features or screens in `mobile/`; no "on mobile too" planning;
shared `frontend/src/modules/*` need not be hand-fixed for mobile; a capability that
exists nowhere on web is not created on mobile (build it on web first). Frozen until the
user says otherwise.

**Rejected alternatives.** Parallel web+mobile work; keeping the "both platforms at once"
rule.

**Consequences.** `mobile/AGENTS.md` stays as reference only. Docs follow the code: the
stale `useRealtimeStream.ts` name in `mobile/metro.config.js` is a possible code bug to
fix by a separate job.

## Service name vs item name

**Context.** The service («Gilam yuvish») and the item the customer sees («Gilam») need
different names; the picture used to be guessed from the name, and «Palos» was mistaken
(2026-11-22).

**Decision.** `services.item_name` is the ITEM the customer sees, `services.name` the
SERVICE; `services.item_kind` drives the picture; one rule file
(`common/settings/service-catalog.ts`). The rule itself lives in
[orders/intake-and-list.md](../agents/orders/intake-and-list.md).

**Rejected alternatives.** Guessing the picture from the name.

**Consequences.** Guard `service-catalog.spec.ts`; old services with empty fields fall back
to a name guess.
