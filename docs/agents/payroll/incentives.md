# Incentive rules (rag'bat)

Applies to: `backend/src/modules/incentives/**`, `backend/src/entities/incentive-rule-version.entity.ts`, `frontend/src/modules/incentives/**`, `frontend/src/components/incentives/**`, `frontend/src/pages/IncentivesPage.tsx`
Guard specs: `backend/src/modules/incentives/incentive-math.spec.ts`, `backend/src/modules/incentives/incentive-dimensions.spec.ts`, `backend/src/modules/payroll/incentive-bonus-pay.spec.ts`, `frontend/src/modules/incentives/progress.spec.ts`
Last verified: 2026-12-23

Examples: «Sex bir kunda 400 m² yuvsa — har m² uchun +200», «haydovchi haftada 30
buyurtma qilsa — +100 000». An incentive is SEPARATE from the tariff. Why these
choices: [ADR P6](../../decisions/0003-payroll.md#p6-incentives-separate-from-the-tariff).
Single source: `modules/incentives/` — `incentive-math.ts` (pure rules),
`incentives.service.ts`, `incentives.scheduler.ts` (every 5 minutes). Frontend:
`modules/incentives/` (web + mobile), screens `components/incentives/`. The rules below
are written for the team + daily + m² example but apply to every period («day» =
period).

## Four dimensions

A rule is defined by four dimensions, chosen ONLY at creation (another dimension is
another rule):

| Dimension | Values |
|---|---|
| `metric` (the role follows; `incentive-catalog.ts`; workshop metrics count every workshop person who did that work — `sumByWorker`, owner 2026-12-21: in a team pot such a person over the minimum takes a share; a period still open on 2026-12-21 is counted by the new rule from its start; guard `incentive-eligible-by-job.spec.ts`) | `washed_area`, `packed_area`, `on_site_area` (m²), `driver_orders` (pieces) |
| `scope` | `team` — «Jamoa rejasi», a minimum + tiers; `individual` — «Shaxsiy reja», each on their own |
| `period` | `day` / `week` (Mon–Sun) / `month` (calendar) |
| `reward_kind` | `per_unit` — +so'm per unit; `fixed` — a fixed sum, ONLY the highest reached tier (not additive); in a team — a common pot, split among those past the minimum by contribution |

- **One non-archived rule per slot (metric × scope × period)** (`incentiveSlotKey`; server `assertSlotFree`; the form says so in advance; the new-rule dialog opens from a FREE slot). For an extra level add a tier to that rule.
- **Rule writes go one at a time per company** (`@SerialId('company')` on `IncentivesController`, 2026-12-23): the slot and the «one future change» are checked and then written, so 8 fast presses used to create up to 4 equal rules, each paying the same m².
- **The «Rag'bat» row in the employee account speaks for the rule's metric, scope and reward** (`incentiveDetails` → `IncentiveRowPanel`, 2026-12-23): items of the whole period and of that work only, «safar» for a driver, the shared pot or the goal instead of «m² × so'm» for a fixed sum. Before, it knew only the daily team wash: a weekly bonus listed Monday's carpets, a driver read «Siz yuvdingiz 4 m²».
- **A team pot is split to the exact so'm** (`splitWhole`): rounding each share alone gave 100 001 out of 100 000.
- **A period is whole** — `snapPeriodStart`: weekly from Monday, monthly from the 1st (the form says «… dan boshlanadi»). The result is written at the period start (`incentive_days.day_key` = start, `period_to` = end); the version is the one in force at the period START. `min_measure` and `reward_mode` mean something only for `team` / `per_unit`.
- **Driver volume** — the pickup payee (`PICKUP_PAYEE_SQL`) + `picked_up_at` and `delivery_driver_id` + `delivered_at`, each counts 1 (the driver metric is «safar»: pickup and delivery are one each). There is no work row, so it is a separate branch (`contributions`).
- **Unit and period are PARAMETERS** in the UI: templates use `{{unit}}` (m² / ta), `useIncentiveT` adds it to each text; notifications get the raw `unit` and `periodFrom/periodTo`. A WATCHER (owner) of an individual plan sees «N / M xodim yetdi» + a list (`WatchIndividual`), not «maqsadingiz 0/40». Reaching a personal goal sends `incentive_goal_reached`. The results list is named by period («Kunlik / Haftalik / Oylik natijalar»); for a personal goal a row reads «Maqsadga yetdi: N / M», not «jamoa». Migrations `1792250000000-IncentiveDimensionsEnum`, `1792260000000-IncentivePeriodTo`. Guard: `incentive-dimensions.spec.ts`.

## Tiers and the calculation method

- **A higher tier never pays LESS** (`tierOrderIssue`) — backend `cleanTiers` rejects it; the form shows the error on the row and hides the example block. With «highest tier» semantics 200 → 50 000, 300 → 30 000 would punish the one who did more; the user had entered it that way and asked «200 da 50, yana 100 da 30 qo'shiladimi?».
- **The calculation method is NOT chosen in the form** — everything is «one price» (the reached tier's price for the whole volume). Server code ALWAYS writes `FLAT` (`incentives.service.ts`); migration `1792270000000-IncentiveFlatOnly` moved old `bracket`/`excess` rules to a new version from the next period. Tiers are never added together — only the highest reached. Legacy versions may still carry `bracket`/`excess` (`reward_mode` and calculation branches stay for them; the detail row shows only when not `flat`); the old table is in [legacy](../../legacy/payroll-monthly-advance.md#incentive-calculation-method-table-superseded).
- Rejected rule wording: with «Eng yuqori pog'ona» («the highest tier») 200 → 50 000 and 300 → 30 000 would punish whoever worked more. «Pog'ona-pog'ona» («tier by tier») and «faqat oshgani» («only the excess») were rejected twice as unclear. The form example used to say «550 m² qilsa» («if it reaches 550 m²») with a boundary of 500 — an invented number.
- **Example block shows RANGES, only entered numbers** (`RulePreview`): «200 dan 300 m² gacha — +50 000», «300 m² va undan ko'p — +80 000»; for a fixed sum «Pog'onalar qo'shilmaydi: 300 m² qilsa +80 000, 130 000 emas»; per unit «300 m² × 300 = +90 000». Never an invented number.
- **A team's fixed sum is a COMMON pot, split (IMPORTANT).** The name says WHOSE (`rewardKindKey`): team «Umumiy summa — bo'linadi», individual «Qat'iy summa — har xodimga»; tier mark `tierLabelKey` («800 m² → umumiy 500 000»), column «Umumiy summa, so'm». The example is a TABLE (range → sum) and exact arithmetic: «500 000 × 200 ÷ 800 = 125 000» (split over the total of those past the minimum). Per-unit has no split — the text never says «bo'linish».
- **Volume** = the day's PAID washes: `washer`, `counted`, m² services only, with the share — the same rule as pay. A REWASH counts too (a new `counted` row, paid — the team really washed that carpet that day); a returned poor wash (`returned`) does not (no pay, there is a penalty). The old «first wash only» condition (`NOT EXISTS`) was dropped («ish sifatida tan olinadi-ku»). A day is FROZEN once computed: a wash returned later does not deduct from a past day (the owner cancels the incentive if needed).
- **«Har bir xodim kamida» (formerly «Shaxsiy minimum») — a FIXED m²** (`min_measure`, default **30**), ONE for all tiers; 0 = anyone who washed gets it. A worker past the minimum gets the price of the HIGHEST tier the team reached. The minimum is NOT repeated on tier rows — once at the top and in the hint. `min_share_percent` columns are history only (not read). Migration `1792180000000-IncentiveFixedMinimum`.
- **Extra** is «+200 so'm/m²», not absolute «1700» (an employee on a personal tariff would earn less).
- **Personal-goal ladder** (`selfLadder`): per tier the m² needed, «Olasiz: +X» / «Sizga yana N m²» / «Jamoaga yana N m²»; a day-result notice says «600 m² pog'onasi uchun 72 m² kerak edi». **Markers on the bar** (`progressMarkers`): the scale goes to the next tier; lower thresholds are marks on the line, so passing «400» at 450 / 600 shows not only by colour.
- **A personal goal is a milestone TRACK** (`IncentiveMilestoneTrack`, Uber Quest style): equal segments, threshold and sum under each stage, no «+». NO explanatory text («… o'rniga», «… emas») — the user rejected it: draw the card, do not explain it.

## Versions and changes

- **Versions** (`incentive_rule_versions`) — tiers, minimum and state apply FROM A DATE; stopping/enabling is also a version. For a daily rule «Bugundan», not «Hozirdan» (`INCENTIVE_EFFECTIVE_COPY`). A reduction (`isVersionReduction` — stop, a sum decrease, a threshold/minimum increase) cannot start today; the exception is correcting a version written today. One version per day. A computed rule is not deleted — archived. A higher minimum m² is also a reduction.
- **Not-started rule ≠ future change; a running rule has ONE future change (IMPORTANT).** A future-dated record is an ordinary «Boshlanadi: …» record — edit changes it IN PLACE (conditions and start day: `notStartedVersion` updates the version), delete removes it; there is no «Kelgusi o'zgarishlar» block, no «Bugun» box, no «To'xtatish», no day results. A running rule has ONE future version at a time (same rule as the pay plan): while it exists «Tahrirlash» and «To'xtatish» are hidden with the hint «avval bekor qiling»; the server rejects another date's second one (`writeVersion`) and stopping a not-started rule. One error text = one toast (`appToast` — `id`).
- **Week/month do NOT split — a change applies from the NEXT period (IMPORTANT).** Condition, stop and re-enable in a weekly/monthly rule take effect from the next period start (`snapPeriodStart` moves the date FORWARD: 16 September → 1 October); a started period finishes with the condition it started with. If today is a period start, «shu davrdan» is also possible (for a reduction — correction only). The choice shows EXACT dates: `IncentivePeriodStartPicker` («Keyingi oydan — 1-oktabr», `periodStartOptions`); the daily «Bugundan / Ertadan» was a lie here (a stop chosen «ertadan» took effect 2 weeks later). A daily rule keeps `RateEffectivePicker`. Stop mid-month and re-enable in the same month → the scheduled stop is CANCELLED (`undoIfRevert`); previously an empty «1-oktabrdan faol» change stayed. Picker: `IncentivePeriodStartPicker.tsx`.
- **Archive at period END.** A daily rule works to the end of today, weekly/monthly to the end of the current period (`archiveEndDay`, `archiveEndsOn` in the response), fully paid, then archived. Meanwhile the state is `ending` («30 sentabr gacha, keyin arxivga»): it stays in «Faol», progress and reminders run (`runsOn`), the condition does not change (`assertNotArchived`), the only action is «Arxivlashni bekor qilish». Changes scheduled after the archive date are cancelled. The SLOT stays occupied to the period end: a replacement rule may start next period.
- **A rule that has not started is deleted, not archived** (server refusal in `archiveRule`, 2026-12-23): archiving cancels future versions, and after a restore the rule had none — it neither ran nor could be edited, but held its slot.
- **Two cancels at once** (from the results and from the employee account): both lock the bonus row first, then the award. The opposite order made the database kill one of them («Ichki server xatosi»).
- **Restore from archive** — if the period ended it is the same rule as re-enabling: «qachondan?» is asked (`IncentiveRestoreDialog`), FORWARD only, archived periods are `skipped`. The gap is also written as versions: stopped from the archive end, active from the chosen day (`scheduleRestart`, 2026-12-23) — with `skipped` rows alone the old active version stayed in force and a worker saw money for a day that would never be paid. There is NO immediate-stop mechanism — after the period ends that period's incentive is cancelled with a reason in «Natijalar».
- **Rule dialog** (`IncentiveRuleDialog`): a live sentence under each tier («Jamoa kunda 400 m² ga yetsa — har m² uchun +200 so'm»), below it «Qanday ishlaydi — misol» with THIS rule's numbers (`RulePreview`). The date block is «Qoida qachondan boshlanadi» for a new rule (`INCENTIVE_EFFECTIVE_COPY_NEW` — no «eski tarif») and «Yangi shartlar qachondan» on edit (`_EDIT`).
- On the work queue (`/workshop/wash`, `/workshop/pack`, mobile `WorkshopLocationsScreen`) a compact STRIP (`IncentiveStrip`) shows instead of the full incentive cards.
- **Day result is ONCE** (`incentive_days` unique `(rule_id, day_key)`) and FROZEN: later changes do not recompute a past day. If the server was down the last 7 days are filled. «Who did not get it» is stored too (`incentive_awards.qualified = false`).
- A percent-style share was rejected as «adolat» («fairness») that is not fair: it shifts through the day and depends on how many are washing (a manager washing 2 m² lowered everyone's minimum). The result also stores «kim olmadi» («who did not get it»): `incentive_awards.qualified = false`.

## Money: a bonus on its own DAY

An incentive is a **BONUS on its own day** (`payroll_adjustments.incentive_award_id`,
`writeBonus`): dated end of day (23:59:59), SALARY expense + ledger, the same path as
other bonuses (balance at once). It used to be written to the work row
(`bonus_unit_rate`) and land when the ORDER closed: split across orders in
«Yakunlanishi kutilmoqda», invisible on the day it was computed («rag'bat bir kunlik
yuvilganlarni yig'ib chiqadi-ku» — it is not order work). `bonus_unit_rate` is no longer
READ (the column stays); `logMeasureAndEarn` is the tariff only. In the account the row
is «Rag'bat» (trophy), not «Mukofot» (`row.incentive`). The scheduler has no tenant
context — pass `companyId` explicitly to the ledger.

- **Cancel** (reason required, an employee or a whole day) — the bonus row is closed like «Bekor qilish» in the account (NOT deleted; the balance gets it back on the cancel day). TWO-WAY: cancelled from the account → the incentive too (`cancelAdjustment` → `IncentiveAwardStatus.CANCELLED`). A system row (`isSystemAdjustment`) has no «O'chirish». Migration `1792190000000-IncentiveBonusAdjustment`.
- **Notices** (topic `payroll`): rule change (`incentive_rule_*`), team reached a tier (`incentive_team_reached`, once per tier via a claim key), day result (`incentive_awarded` / `incentive_missed`), cancelled.
- **Audit trail** — the versions themselves (who, from when, what) and who/when/why on a cancelled bonus. Migration `1792160000000-IncentiveRules`.
- **Progress** — `GET /incentives/progress`: the washer's home, the top of the wash queue (web and mobile) and the owner panel. Demo: `npm run db:seed-incentives` (starts demo rules in the past, fits tiers to demo volume and computes past periods with the REAL `evaluatePeriod`; creates no new work; does not touch a computed rule).

## Place and screens: «Moliya → Rag'batlar» (`/incentives`), NOT Settings

An incentive is management work: live state, period results and a money action
(cancel). It used to sit in «Sozlamalar → Rag'bat qoidalari» in a narrow column in one long
card (4 rules — 5 800 px). Now the `/losses` pattern:

- List (`IncentivesPage`) — sections `Faol | Boshlanmagan | Arxiv` (`ruleSection`), ONE row per rule: the current-period state and the sum written in that state (`periodEstimate`, `goalReachedCount` — web/mobile share them).
- Detail `/incentives/:id` (`IncentiveRuleDetail`) — left the current period and results, right the conditions and the «Amallar» card: each action WITH ITS CONSEQUENCE (`ActionRow`, `incentives.actionsCard.*`). NO buttons in the header; the state badge sits BESIDE the title (`PageHeader.titleAdornment`). Phone order: current period → conditions/actions → results.
- The current-period card is THREE NUMBERS (`StatTile`): «Hozir», «Keyingi pog'onagacha» (with what it gives) and «Xodimlarga yoziladi»; under the bar «30 sentabr kuni tugaydi · 3 kun qoldi». For a team's common sum an employee row shows the SHARE (%), not the same tier mark for all. The header shows only what is counted; the rest is in «Shartlar» (no repeats). The card is white.
- On the owner's home page — a SUMMARY, not the employee card (`IncentiveDashboardSummary`): one row per rule (state line + estimated sum), AFTER the «Diqqat» block; NO total in the heading («qatorlardagi natijalar yetadi»). Employee cards used to sit above «Moliya» and push revenue off screen: for the owner an incentive is watching, not a work queue.
- Access — owner and cashier view (`canAccessFinance`), only the owner edits (`canManageIncentives`); the cashier is also a supervisor (`SUPERVISOR_ROLES`, otherwise the list has no live state). Mobile is READ-ONLY (`app/incentives*`). Old `/settings?tab=incentives` → `/incentives` (`SettingsRoute`). Guard: `frontend/src/modules/incentives/progress.spec.ts` (also the home summary).
