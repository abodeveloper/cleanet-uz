# 0011 — Company entitlements (what works for a company, and why not)

- Date: 2026-12-04
- Status: accepted (phases 1–2 of 3)
- Decided by: project owner («0-bosqichni boshla», «1-bosqichni boshla» on the
  super admin analysis, 2026-12-04)

The RULE lives in [platform.md](../agents/platform.md) («Company entitlements»); this file
keeps the WHY and the rejected options.

## Context

The owner: every tenant is managed wrongly — AI, SMS, the Telegram bot, Instagram, face
login, the Kabinet and more can be switched per company, but nobody can see in one place
what works for a company and who turned what off. The analysis found:
- no tariff/plan at all: `companies.monthly_fee` says «Tarif EMAS»;
- about fifteen flags on `companies`, a JSON blob (`customer_bot_settings`) and
  `platform_settings`, controlled three ways (super admin permission + owner switch for SMS;
  super admin switch for AI; owner-only for the rest);
- each gate decides on its own (`CustomerSmsService.policy`, `resolveLlmConfig`,
  `customerChannels`), so a screen showing «why is it off» would have to copy them.

## Decision

- ONE pure function `resolveEntitlements` (`common/entitlements/company-entitlements.ts`)
  answers per feature of `COMPANY_FEATURES`: `active`, the first blocking `reason`
  (`ENTITLEMENT_REASONS`), and `allowed` (can the owner fix it themself). Same pattern as
  `resolveSubscription` and `buildPortfolio`.
- It does NOT re-implement the gates: the pure parts are shared — `smsOffReason`,
  `aiBlockReason` (`common/entitlements/feature-rules.ts`) and `customerChannelAccess`. The
  gates keep enforcing; a parity spec proves the view equals them.
- Phase 1 had plans as a code constant; phase 2 (same day, the owner said «davom et» to the
  mock-up `docs/mockups/2026-12-04-imkoniyatlar.html` and its four open questions) moved them into
  the database: plans are edited by the super admin on screen (not by PR), every existing company
  went to an all-features plan, and the plan price only PREFILLS the company's monthly fee.
- Features Cleanet pays for or that serve customers are gated at RUNTIME; features run on the
  company's own accounts or that protect it (face login, attendance, telephony, Click, Instagram
  connection) are gated at SWITCH-ON only: turning face login off silently weakens security,
  cutting attendance mid-month breaks the payroll count, and these cost Cleanet nothing.
- Read-only endpoints: `GET /entitlements/me` (owner) and
  `GET /entitlements/companies/:id` (super admin). Own path, not under `/companies/:id`,
  so `me` vs `:id` route order cannot break it. Only states and reasons, never secrets.
- Phase 3 (built 2026-12-05): plan limits (AI $, SMS parts) between the company's own value and
  the platform value (`inheritLimit`), and owner-side «Tarifingizda yo'q» notes. Rejected: copying
  the plan limit into `companies.*` when the plan changes — a later plan edit would not reach the
  companies, and «own» could no longer be told from «inherited». The per-person AI daily maximum
  joined the plan the same day (owner's request).

## Rejected

- **One more `*_allowed` column per feature** (like `sms_allowed`): quick, but 20+ columns,
  still no plan, more confusion.
- **An external feature-flag service** (Unleash, LaunchDarkly): a new dependency and an
  outside service for what is a business right, not a deploy flag.
- **A resolver with its own copy of each rule**: it would drift from the real gates — a
  fourth place where rules live. Hence shared pure functions + the parity spec.
- **Moving all flags into one `features` JSON now**: a big migration with data risk; the
  resolver over existing columns comes first.
- **Hiding switched-off features in the UI only**: hiding is not protection (AGENTS.md).

- **Cutting switch-gated features off at runtime when a plan drops them**: see above (security,
  payroll).
- **Writing the owner's switches off when a plan drops a feature**: the choice would be lost when
  the plan returns it; the gate computes, it does not write.
- **Plans only in code, changed by PR**: the owner wants to sell and adjust plans on screen.

## Open (owner decision)

- `sms_allowed = false` also WRITES the owner's `customer_sms_enabled` off
  (`CompaniesService.update`), on purpose: when permission returns, SMS must not resume
  by itself. A computed model would keep the owner's choice and resume. Not changed.
