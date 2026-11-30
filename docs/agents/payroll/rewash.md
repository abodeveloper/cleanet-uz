# Rewash penalty: rule, limit, page, notices

Applies to: `backend/src/modules/payroll/rewash-penalty.rules.ts`, `backend/src/modules/payroll/rewash-rule.service.ts`, `backend/src/modules/payroll/rewash-overview.service.ts`, `backend/src/modules/payroll/rewash-window.ts`, `backend/src/common/enums/index.ts`, `frontend/src/pages/RewashPage.tsx`, `frontend/src/components/payroll/RewashRuleDialog.tsx`, `frontend/src/components/payroll/MyRewashCard.tsx`
Guard specs: `backend/src/modules/payroll/rewash-overview.spec.ts`, `backend/src/modules/payroll/rewash-rule.spec.ts`, `backend/src/modules/payroll/rewash-notify.spec.ts`, `backend/src/modules/payroll/rewash-penalty.spec.ts`, `backend/src/modules/orders/rewash-categories.spec.ts`, `frontend/src/pages/rewash-page.spec.ts`, `frontend/src/components/payroll/my-rewash-card.spec.ts`
Last verified: 2026-11-30

Rewash («qayta yuvish») is the reverse side of incentives, which is why its page sits
NEXT to them. The automatic pay-back of the credited work sum is a different mechanism:
[work-pay.md](work-pay.md#rewash-the-same-amount-is-reversed-automatically). Rationale:
[ADR P9](../../decisions/0003-payroll.md#p9-rewash-limit-and-versioned-rule).

## Page `/rewash`

Finance group, owner + cashier: the rule and the month result on ONE page. (The rule used
to sit in «Sozlamalar → Ish haqi tariflari» among tariffs, and «this month, how much was
deducted from whom» had no all-employee answer — each card had to be opened.) Route
`App.tsx`, access `role-access.ts`.

- **The page window is the CALENDAR MONTH** (`?month=YYYY-MM`) — a REPORT window. The penalty limit depends on WORK, not on a month (see «Limit» below). It is not tied to the payout rhythm either: the rhythm differs per employee.
- **The sum is from the account rows THEMSELVES** (`GET /payroll/rewash`, `RewashOverviewService` → pure `buildRewashOverview`): a returned work row + its linked fixed penalty (`penalty_adjustment_id`) and returned pay (`pay_reversal_adjustment_id`), `cancelled_at IS NULL`. So the number always equals «Hisob → Jarimalar» opened from a row.
- **One return = item + the return instant** (it may hold several work rows). The same carpet returned twice in a month is two returns.
- **The «Limit» column** only in «Limit + jarima»: the employee window's CURRENT state (to month end or now), from `windowReturnCounts`.
- **The rule dialog** (`RewashRuleDialog`) submits only rewash fields — it is not a work tariff, «qachondan» is not asked. Editing is the owner only (`canManageRewashRule`). Mobile reads only.
- The page has two sections: «Natijalar» (month cut) and «Qoida» (the effective rule, the pending change «eski → yangi», «Qanday ishlaydi», history).
- Where the penalties are listed for the owner: the question «bu oy kimdan qancha ushlandi» («how much was withheld from whom this month») had no all-staff answer — each card had to be opened one by one.
- **The page says why there is NO penalty** (`rewashChargeStatus`): within the limit / share 0% / cancelled / penalty off. «Limit ichida» only if truly within the limit in chronological order — otherwise no explanation (never a false reason). The return share is by WORK row: a rewashed carpet is worked again, by-item counting would push the share over 100%.

Guards: `rewash-overview.spec.ts` (backend), `frontend/src/pages/rewash-page.spec.ts` (frontend + mobile).

## Default rule — «Limit + jarima», 2 free in the last 100 jobs

`DEFAULT_REWASH_MODE`, `DEFAULT_REWASH_FREE_QUOTA`, `DEFAULT_REWASH_WINDOW`. «Har biriga»
punishes someone who erred once; a limit tells a mistake from a REPEATED one. The penalty still
comes OFF. Modes are only TWO: «Har biriga» and «Limit + jarima». «Bir martalik»
(`flat_if_any`) was removed — it was a monthly count too; old versions read as «Limit +
jarima» via `effectiveRewashMode`. Defaults in `rewash-penalty.rules.ts`; the DTO accepts only
`PER_RETURN` / `FREE_QUOTA` (`rewash-rule.dto.ts`).

## The limit is the LAST N JOBS, not a month (IMPORTANT)

«3 free per month» («Oyiga 3 tasi bepul», «3 tasi bepul») gave a worker with 600 carpets and one with 40 the same limit — the busy
one was punished (0.5% and 7.5% scored equally). Now: within the employee's last N finished work
rows so far (washing, packaging, on-site; `counted`/`returned`) up to K returns are free. N
(`window_size`, 1…1000) and K (`free_quota`) are set by the company, K < N (server and dialog
check). A «job» is a work ROW, per piece: a carpet washed by a team is one job for each
participant, a rewashed carpet is a new job.

- **The decision is made AT THE RETURN and SEALED** (`order_item_work_logs.rewash_window_ordinal`). The window slides with the next job, so it cannot be recomputed later — that is why `RATE_THRESHOLD` (a percent) was removed. The page's «limit ichida» mark reads the seal; for old returns with no seal the old chronological count is the fallback.
- **Counting starts when the rule (version) took effect** (`rewashCountFrom`): a new rule — a new count. The window SQL is in ONE place (`rewash-window.ts` → `windowReturnCounts`): the penalty and the page both call it.
- Enlarging the window is harder on the employee (more returns accumulate), shrinking is more favourable (`isRewashChangeFavourable`).
- Migration `1792590000000-RewashWorkWindow`: in a company with a limit rule ON the current rule's copy becomes a new version FROM NOW — returns of the monthly period do not count against the employee in the new window; «Bir martalik» → limit (the first N−1 are free).

**The window counts RETURNS, not items (IMPORTANT).** One return = item + the return
instant (to the second). A carpet returned a second time is a second mistake. Earlier
`COUNT(DISTINCT order_item_id)` and the current ITEM were counted: the first return of a
twice-returned carpet dropped out of the count and an employee over the limit got no penalty.

**The penalty goes only to THIS return (`latestReturn`).** It used to take every
penalty-less returned row of the item — including an earlier free return — and spread the
penalty backwards, taking date and reason from the old return. Both errors surfaced on the
«Qayta yuvish» page.

## The rule is VERSIONED — one month, one rule (IMPORTANT)

`rewash_rule_versions` (`RewashRuleService`, `PUT /payroll/rewash/rule`). A mid-month change
gave two confusions: on the day «3 free» was switched on, the month's earlier returns ate the
limit (the employee got a penalty on the first return) and past months were read with the
current rule.

- A change of an ENABLED rule takes effect from the NEXT MONTH start (Tashkent day 1); ONE pending change, cancellable (`DELETE …/pending`).
- Switching OFF — at once (in the employee's favour); ON from off — at once, the limit counts from that moment (`rewashCountFrom`).
- If there has been NO RETURN under the current rule — at once (`isLocked`): the rule was never applied, nothing to confuse. A new company in its first days can fix the setting freely (turned on 5 October, changes the sum on the 7th — no wait for 1 November). After the first return the rule «freezes». `locked` is in the status response — the dialog says so.
- After the first return the rule «qotadi» («freezes»); the state carries `locked`, the dialog says so.
- The date is the CALENDAR month, not the company's start day (a company started on 5 October still changes on 1 November, not 5 November).
- The penalty and the page read each return with THAT instant's version (`ruleAt`). `payroll_settings.rewash_*` is only a mirror; `PUT /payroll/settings` no longer writes them.
- The versions table has its OWN enum type (`rewash_rule_versions_mode_enum`): a type shared with `payroll_settings` broke TypeORM `synchronize`.
- The dialog says it BEFORE saving (`rewashEffectiveNote`, a backend mirror). Migration `1792300000000-RewashRuleVersions` (the current rule moves as the first version «from the beginning»). Guard: `rewash-rule.spec.ts`.
- **A change in the employee's FAVOUR applies at once** (`isRewashChangeFavourable`): the sum decreased and/or the free limit grew (mode and shares equal). A heavier change (sum up, limit down, mode or share) — from next month. If several things change and one is heavier — ALL from next month (half the rule this month, half next is not allowed). The reason (`reason`) is shown in the dialog beforehand.

## The employee knows the money side

- At a return the `rewash_charged` event is written (in the same transaction; metadata per employee: penalty, returned pay, status, which return in the last N jobs, window, limit). The notice goes through the queue: «Qayta yuvish: hisobingizdan 48 850 so'm ushlandi — #29 · Jarima · Ish haqi · Oxirgi 100 ta ishingizda 4-qaytish · Bepul limit». Within the limit — «jarima yozilmadi»; penalty off / share 0% — «ish haqi qaytarildi». Topic «Ish haqi», SEPARATE from the «qayta yuving» task notice.
- When the rule changes or a pending change is cancelled, workshop staff (washer, packager, on-site washer, manager) are notified AT ONCE, even if it takes effect next month (`notifyStaff`).
- Employee card (`MyRewashCard`, web and mobile) — home and «Hisobim»: this month's returns, deducted, limit cells, the effective rule, the upcoming change, last returns. Source `GET /payroll/rewash/me` — only the own deduction.
- Migration `1792310000000-RewashChargedActivity`. Guards: `rewash-notify.spec.ts`, `frontend/src/components/payroll/my-rewash-card.spec.ts`.

## Rewash reasons: ONLY wash quality (`REWASH_CATEGORIES`)

Dog' qolgan · Chang / qum chiqyapti · Hid qolgan · Shampun qoldig'i · Rang yuqqan · Boshqa
(a note is required). «Noto'g'ri o'lcham», «Qadoq» and «Shikast» used to be selectable too: the
item went back to the wash queue and the washer's penalty and pay were deducted for a mistake
that was not theirs, while a clean carpet was washed again; «To'liq tozalanmagan» was vague.
Old values stay in the enum (`LEGACY_REWASH_CATEGORIES`) — history, reports and penalty
rows read them by their own names; the server rejects them on a new request
(`@IsIn(REWASH_CATEGORIES)`). The web and mobile pickers use THIS list, not the labels
dictionary (which has the old names). The picker dialog has a short hint per reason and the
reminder «o'lcham, qadoq, shikast — qayta yuvish emas». Guards:
`backend/src/modules/orders/rewash-categories.spec.ts` and `frontend/src/modules/orders/rewash-categories.spec.ts`.

Code note: the comment in `payroll-settings.entity.ts` (~line 20) still says the rewash
window is the calendar month — outdated; `window_size` in
`rewash-rule-version.entity.ts` is right. Fix the comment when you edit that code.
