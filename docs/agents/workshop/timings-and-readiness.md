# Configurable timings and company readiness

Applies to: `backend/src/common/settings/timing-rules.ts`, `backend/src/common/settings/company-readiness.ts`, `backend/src/modules/payroll/pay-readiness.service.ts`, `backend/src/modules/readiness/**`, `backend/src/modules/notifications/notification-scheduler.service.ts`, `frontend/src/modules/readiness/**`
Guard specs: `backend/src/common/settings/timing-rules.spec.ts`, `backend/src/common/settings/company-readiness.spec.ts`, `backend/src/modules/payroll/pay-readiness.spec.ts`, `backend/src/modules/orders/workshop-gates.spec.ts`, `frontend/src/modules/readiness/readiness.spec.ts`
Last verified: 2026-12-20

Why behind these rules: [ADR 0006 §7 and §8](../../decisions/0006-workshop-orders.md).
The settings screens («Sozlamalar → Ish qoidalari») are described in the conventions doc. Timing settings UI: «Sozlamalar → Ish qoidalari → Muddat va eslatma sozlamalari» (four groups: promise period, workshop, reminders, express and urgent).

## Configurable TIMINGS
Time numbers must not be frozen in code: how long drying lasts, how early a reminder
comes, how long an express order waits all differ per company.

- Single source: `backend/src/common/settings/timing-rules.ts` (`COMPANY_TIMINGS`). Stored in
  `companies.timing_rules` (JSONB).
- Defaults equal today's behaviour: `drying_hours` = **0** (no drying wait), reminders 60/15
  minutes, express 20/45 minutes.
- **Drying time lives on the item KIND** (owner, 2026-12-09): `Service.dryingMinutes`, set for the whole
  category in the category dialog (hours + minutes; empty = no reminder). A carpet and a blanket on the same
  wash line do not dry alike, so neither the company `drying_hours` nor the line `dryingHours` (built and
  dropped the same day) fits. Migration `ServiceDryingMinutes1797500000000` copied the line value, else the
  company value, into every workshop service. The company key stays in `COMPANY_TIMINGS` ONLY as the fallback
  for items washed before (empty `dry_ready_at`); it is no longer in Settings or the AI settings list.
- **Default drying time by item KIND** (owner, 2026-12-17 — a flat 4 h for every kind was rejected
  the same day: carpet ≠ mattress): `defaultDryingMinutesFor` / `DEFAULT_DRYING_MINUTES_BY_KIND`
  (carpet 4 h, quilt 6 h, mattress 8 h, pillow/curtain 3 h, toy 2 h, …). Migration
  `DefaultDryingMinutes1798200000000` first filled nulls with 240; `DryingMinutesByKind1798300000000`
  retargets those 240s by `item_kind` and refreshes washed `dry_ready_at`. New services use the kind
  default. Category dialog still overrides per kind; clearing the field means no reminder.
  Fallback constant `DEFAULT_SERVICE_DRYING_MINUTES` (240) remains for unknown kinds.
- It is FROZEN on the item at wash end (`order_items.dry_ready_at`; no drying time → `washedAt` itself, so the
  old company fallback never applies to a new wash). Every reader goes through `dryReadyAtOf`.
- **Drying time of ONE item** (owner, 2026-12-22: weather and season differ). The kind's time stays the default; the
  finish-wash dialog hides the choice behind «Vaqtni o‘zgartirish» (`WetTimeFooter`, `CompleteWashDto.dryingMinutes`), and
  a washed item can be given more time later, counted from NOW (`DryingTimeButton`, `setDryingTime`): an item whose time
  is up but which is still wet goes back to «Qurimoqda». Only `dry_ready_at` of that item changes; the reminder claim key
  holds the ready time, so it comes again. Once the next job has started the time cannot change. A changed time reads
  «belgilangan», never «odatda» (`dryingTimeKey`). Rejected: chips always open — most items keep the usual time.
- **Drying is a REMINDER, not a gate** (owner, 2026-12-09; pack UI split 2026-12-17). A washed item with a
  drying place or kind time sits in «Qurimoqda» of its next job — the extra work after washing, else packing
  (`stage=drying`) — and moves to that queue when the time is up; pack `stage=queue` is the rest.
  The card shows state, ready hour, time passed and the usual time in one block (`DryingStatus`), green «Qurigan bo'lishi mumkin» when the
  time is up. Starting the next job from drying (including early) only asks «qurigani aniqmi?» in the confirm
  dialog. When the time is up the scheduler sends `item_dry_ready` («Buyum qurigan bo'lishi mumkin») to
  packers (`dryingReadyReminders`), or to whoever does the next extra work (text `item_work_dry_ready`). Rejected: the old gate (`applyDryingFilter` hid the item,
  `ensureDried` refused `startPackaging`) — weather and season change drying; whether it is dry is a human
  check. Guard `workshop-gates.spec.ts` keeps it a reminder. Pack tabs are visibility, not a gate.
- **The scheduler sees all companies in one tick**, so the query window opens on the WIDEST setting,
  then each order is filtered with its own company's limit (`CompanyTimingsService.forCompanies` —
  one query, no N+1).
- The reminder «claim» key does not depend on the setting (`pickupFirst:` / `pickupLast:`), else
  changing the setting would resend the reminder.

**Urgent is a SEPARATE threshold from express.** If both used one setting, urgent would lose its
meaning, so `urgent_wait_minutes` and `urgent_stage_minutes` are separate (stricter defaults: 10/25
↔ 20/45). Guard: `timing-rules.spec.ts` checks the urgent threshold is the smaller.

**Ready-by date settings** — `standard_lead_days` (3), `express_lead_days` (1) and `promise_hour`
(18). This is a DELIBERATE exception to «defaults equal today's behaviour»: the automatic promise is
a new capability, switched off entirely by `companies.auto_promise_enabled`. 0 days = «the same day» («o'sha kuni»)
(a real state for express service), so the off-switch is separate. Express cannot be farther than
standard: `applyLeadDaysInvariant` clamps on save AND on read. How the date is computed:
[type-urgency-deadline.md](../orders/type-urgency-deadline.md).

**Day-based reminders** (debt, handing from the warehouse): `*_notice_days` = how many days ahead;
`day_reminder_hour` = at what hour. 0 days = only on the day. The quality-call hour is
`quality_call_hour`.

Settings groups (four): Va'da muddati, Sex, Eslatmalar, Tezkor va shoshilinch.

**Deliberately NOT configurable (in code):** the cron interval, the query-window limits
(`MAX_REMINDER_LEAD_MINUTES` etc., 720 minutes), the brute-force window/limit (security),
subscription warning days (platform rule), push-token expiry, the business time zone.

## Readiness — an unconfigured company must not compute WRONG numbers
Earlier a company could take orders without configuring anything: a staff member with no pay plan
silently got a ZERO rate, and a service with a zero work tariff wrote a zero washer fee, and since
the tariff freezes into `work_log` when work FINISHES it could not be fixed later.

Single source: `backend/src/common/settings/company-readiness.ts` (rules + error texts + the owner
checklist `buildReadiness`).

**The block is at the point of HARM, not for the whole company** — one new employee must not stop
the workshop:
- A staff member whose plan is not confirmed cannot start work and gets no assignments
  (`PayReadinessService.assertCanWork` — wash, packaging, on-site wash, assigning/taking as driver).
- If the staff member works on a work tariff, the service must have a tariff for them (checked from
  `snapshotWorkCompletionRates`: EXACTLY the same source as the frozen tariff; a personal tariff
  counts).
- An order of a type is NOT OPENED without an active priced service and without an executor (driver
  / on-site washer) for it (`assertCanOpenOrder`).
- The owner (and the platform) are not checked. The check runs when work STARTS, not at its end: a
  block after the carpet is washed would freeze the item in the flow. Only NEW team members are
  checked.
- Gate call sites: `order-workshop.service.ts` (wash, pack), `orders.service.ts`,
  `dispatch/order-dispatch.service.ts` (assigning). **When you write a new start/assign path, call
  `assertCanWork`.** Guard `pay-readiness.spec.ts` checks every entry point from the source text.

**«Configured» («Sozlangan») = `compensation_plans.configured_at`**, NOT the existence of a row: when an employee
is created `syncPlanBase` writes a zero-rate row itself. Only `updateCompensationPlan` (the owner
saving) sets the mark — «0 so'm» is a conscious decision too. Migration
`1792460000000-CompanyReadiness` marks existing plans «configured» (a running company must not
stop).

**The owner checklist** (`GET /readiness`, owner only, READ-only; disappears when all is ready):
the full list is on the web dashboard (`ReadinessCard`), the top of «Sozlamalar» has ONE line that
opens it in place (`ReadinessLine`, owner approved the mockup 2026-12-23). The full card on every
settings page was rejected: on a phone it was taller than the screen. A row says what is missing;
every blocker and review item adds ONE short consequence (`readiness.why`, owner 2027-01-02; rejected:
the consequence only on blockers — the owner could not see why to fill the rest in). It must hold for a
partly filled item too: with no customer phone the customer still sees `company.phone`, so the text never
says «ko'rmaydi». The summary gives the count behind the bar («6 tadan 4 tasi tayyor»). Optional and
finished items are folded; a single optional item is named on the fold. The button is «Kiritish» on a
review item, «Sozlash» elsewhere, and leads to the exact
place (`readinessHref`): `?focus=` scrolls to a field and marks it (`useFocusTarget`), `?add=` /
`?opening=` open the dialog (`useUrlAction`) — before that the button on the company page reopened
the same page, and the opening-money action was hidden in a menu of another page. Keys and levels live in
`READINESS_KEYS` / `buildReadiness`; three levels:
- `blocker` — the blocks above. `cashier` IS a blocker: only the cashier accepts money, so a company
  with no cashier has nobody to take driver money or office payments (see the cash model doc, rule
  0).
- `review` — work does not stop but data is missing (contact data, opening money in the cash place).
- `optional` — not in the progress: Click, Telegram bot, the driver (a company whose customers bring
  items themselves works fully without drivers), and the workshop point `workshop_location` (without
  it route estimates and maps do not know the workshop).

**«CONFIGURED» («SOZLANGAN») IS ANSWERED ONLY BY THE DATABASE (IMPORTANT).** The list includes only items visible
from data: is there a service, is the plan saved, is a phone entered. NO button that closes an item
and NO «reviewed» («ko'rib chiqildi») / «save pressed» («Saqlash bosilgani») mark — and they must not return. Items whose defaults work («Ish
qoidalari», «Ish haqi umumiy sozlamalari») have no «unconfigured» state (a default is a setting
too), so they are not in the list. **Do not add to the list what cannot be determined from the DB.**

Opening money in a cash place: `money_places.opening_confirmed_at` (`setOpening` always writes it).
0 so'm is an entered value, but `opening_at` stays empty at 0, hence a separate column; a place
whose window has not been filled allows saving 0 (`place.openingConfirmed`). Cash model: see the
money docs.

The red number on the sidebar «Sozlamalar» item (`NavBadgeKey: 'setup'` = remaining blockers) leads
to this card; the web path map is `READINESS_HREF` (with `?tab=`). The «what is missing» («Nima yetishmayapti») text is one
pure function: `modules/readiness/readiness-text.ts`.
- On mobile the `ReadinessCard` (`features/dashboard/ReadinessCard.tsx`) row opens the relevant screen; mobile settings are separate screens, so it has its own path map `MOBILE_HREF`.

**Also in the staff list.** `GET /users` returns `payPlanMissing` per employee, and `payStructure`
now looks at `configured_at` (earlier the automatic row meant the «Belgilanmagan» filter found
nobody). `PayStructureBadge` draws a red «Sozlanmagan» for `missing`.

**Adding an item:** `READINESS_KEYS`, `READINESS_HREF`, `readiness.items.<key>` in all four locales
— only if its state is read EXACTLY from the DB. Guard
`frontend/src/modules/readiness/readiness.spec.ts` compares with the backend list.
