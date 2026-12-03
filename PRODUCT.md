# Product

<!-- impeccable:product-schema 1 -->

Written 2026-12-03 from the repository (`AGENTS.md`, `docs/agents/`) and the owner's
recorded design decisions. Facts marked *(inferred)* were not confirmed by the owner
yet — confirm or correct them before relying on them. Agent docs stay the authority
for domain rules; this file only carries product context for design work.

## Platform

web

One React web app serves both the staff ERP and the customer cabinet («Kabinet»,
route `/tg/:companyId`, opened as a Telegram Mini App or in a phone browser). The
marketing site cleanet.uz is a separate Next.js app (`website/`). The Expo staff app
in `mobile/` is frozen — no design work there.

## Users

- **Owner** («rahbar») of a carpet/textile cleaning business in Uzbekistan. Not a
  tech person and does not use the word "ERP". Wants to know at a glance what needs
  attention and what money is where. Not payroll staff.
- **Staff**, each with a narrow job: operator (takes orders and requests), cashier
  (the only role that receives money), driver (pickup/delivery at the door),
  washer, on-site washer, packager. Manager supervises; writes only what the owner
  enables. Staff work in different languages (Uzbek Latin/Cyrillic, Russian).
- **Customers** of those businesses: follow their order, see price estimates, pay
  debts, get bonuses, add a relative («yaqin»). They come from the company's
  Telegram bot. *(inferred: mostly on phones, many not tech-savvy.)*
- **Business owners evaluating Cleanet** — audience of cleanet.uz.

## Product Purpose

Multi-tenant SaaS that runs a whole carpet-cleaning business in one system: orders
and the workshop (intake, labels, washing, drying, packaging, warehouse), logistics
(pickup/delivery windows, routes, vehicles with GPS), customers and sales (lead
inbox «Murojaatlar», customer bot, Kabinet, SMS, promotions, referrals), money
(cash places, ledger, day close, owner account), team (attendance, payroll), and
control (activity and audit logs, permissions). Success: the owner runs the
business from it every day and trusts its numbers.

## Positioning

Uzbekistan already has carpet-washing programs; Cleanet's wedge is **AI** — an AI
assistant/analyst that finds problems in the business, and an AI seller in the
customer channels (owner, 2026-11-20). AI leads, but every capability area is still
shown in full. Do NOT pitch «o'zbek tili», Telegram or Click as advantages.

## Operating Context

- Staff screens run on office desktops and on phones in the workshop and on the
  road (drivers at the customer's door set the exact map pin).
- Customers open Kabinet inside Telegram on their phone; also via SMS login in a
  browser.
- Money is cash plus Click; a closed cash day is never edited.
- Labels and receipts are printed in the company's chosen language.

## Capabilities and Constraints

- User-facing text is Uzbek; every string exists in four locales (`uz-latn`,
  `uz-cyrl`, `ru`, `en`), plus a derived new-alphabet Uzbek. Text must survive
  Cyrillic and long Russian strings.
- Order number is written «№ 12» (non-breaking space), never «#12» (SMS excepted).
- Decisions are made on the server; hiding UI is not protection.
- Stack is fixed: React 19, Vite, Tailwind 4, Shadcn UI. Fonts: Inter for all text,
  Plus Jakarta Sans only for the «Cleanet» logotype (no Cyrillic in Jakarta).
- Domain rules per area live in `docs/agents/` — read the relevant doc before
  changing a screen's behavior.

## Brand Commitments

- Name «Cleanet», slogan «Gilam yuvish biznesini boshqarish». Mark = carpet rhombus
  in a water drop (`brand/`, `BrandMark`), kept apart from the name.
- Each tenant company shows its own logo and slogan in Kabinet (on a white plate).
- Copy rules: skill `cleanet-copy`. Never state how a company washes («qo'lda
  yuvamiz»); price estimates always say «taxminan» and why.

## Evidence on Hand

- Brand files in `brand/`; Kabinet illustrations built in code (`Character`, `Rug`
  scenes). No real customer testimonials, metrics or case studies exist — never
  fabricate them, and never fake «oldin/keyin» photos.

## Product Principles

1. **Verdict first.** Say the conclusion in plain words, numbers second as proof;
   separate what needs action from what is fine.
2. **Human units.** Hours and minutes, places on a map, money via `formatMoney` —
   never raw stored values.
3. **Calm, but color with meaning.** No stripes, row tints or decorative color
   («bachkana»), and no all-grey screens either: each state gets its own meaningful
   color; white cards on the grey page.
4. **Fix in place; plan before redesign.** Polish the existing screen; a whole-screen
   rebuild needs the users' questions, current flaws and a wireframe agreed first.
5. **Known patterns, our own look.** Study how established apps solve a pattern
   before inventing one; use competitors as inspiration, never as a template.

## Accessibility & Inclusion

*(inferred)* Readable for non-technical staff and customers on mid-range phones:
large tap targets, short plain-language labels, no meaning carried by color alone,
works in light and dark themes and in all four locales.
