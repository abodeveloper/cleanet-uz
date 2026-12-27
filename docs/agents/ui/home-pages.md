# Home pages by role

Applies to: `frontend/src/pages/dashboard/**`, `frontend/src/components/common/HomeCard.tsx`, `frontend/src/modules/orders/hooks/useNextDriverStop.ts`
Guard specs: `frontend/src/pages/dashboard/office-todo.spec.ts`, `frontend/src/pages/dashboard/home-lists.spec.ts`, `frontend/src/modules/payroll/pay-period.spec.ts`
Last verified: 2026-12-27

Owner, 2026-12-27: asked whether every home page is ideal. Only the operator's was; the others showed zeros, two
contradicting numbers or a button that led elsewhere. Mockups: `docs/mockups/2026-12-27-bosh-sahifalar.html` and the
`-<role>-kompyuter.png` / `-telefon.png` files. The operator's page is described in
[inbox-workspace.md](../leads/inbox-workspace.md), the worker's content in [start-order.md](../workshop/start-order.md).

## One look for every role
- The same green `DashboardHero` and ONE column of `HomeSection`s. Rejected by the owner: two columns side by side and
  an own card colour for the workshop worker («yonma-yon chiqishi chalg'ityabdi»). `/` for a new role follows this too.
- The hero names the person's most important work; its button opens exactly that work. The button carries the name of
  the page it opens. While the numbers load it only greets: «hammasi joyida» must never flash before the data.
- Work to do is one `TodoList`: a row is a link, five rows, the rest behind «Yana N ta». What is in order becomes ONE
  green line (`clear`), never a card. An unknown number (no access, failed request) is not called «joyida».
- A company without a single order gets one sentence (`NoNumbersYet`), not zero cards.
- Every number says its period, and a comparison is with yesterday UP TO THIS TIME (`yesterday` in `getDashboard`):
  against the full day every morning looked like a drop.

## Owner and manager: one list, live numbers first
- `useOfficeTodo` collects, `officeTodo` decides (pure, tested). A finding of the analysis is skipped when the list has a
  live number for the same area (`COVERED`), also when that number is zero: findings are refreshed hourly and stood next
  to a live number that said the opposite. A new check with a live twin is added to `COVERED`.
- The list appears at once, after all requests ended: piece by piece it jumped and showed a finding that then vanished.
- «Kechikkan» has one definition: the deadline day is before today. The finding (`overdueOpen`), the count and the list
  `/orders?deadline=overdue` give the same number. `sortBy=deadline` is the pure deadline order; without it urgent orders
  come first and an urgent one was shown as «eng eskisi».
- Money rows (pay, expenses, debt, cash) only for the owner; the manager's response has no company money
  ([permissions-and-rules.md](../permissions-and-rules.md)). The money field in `homeDay` is called `todayRevenue` on
  purpose: the hiding list looks at field NAMES.
- Owner: `ReadinessCard` is on top only when something blocks the work, otherwise near the bottom.
- `washerKpiItems` is ALL time; the card «Bugun yuvilgan» uses `todayWashed` (the work log, as on the workshop page).

## Cashier
- First the money to receive, one row per person (`handoversByPerson`), then «Bugungi kassa», then pay, expenses and
  debt (debt once). No all-time sums. The four facts always add up to «Kassada bo'lishi kerak»: the third one is the
  remainder (expenses, pay, refunds, transfers), so a new kind of movement cannot break the sum.

## On-site washer and driver
- Washer: the next customer, «Yo'lga chiqdim» (same confirmation and request as the task card; only for a visit of today
  or earlier), today's own customers, money in hand, free jobs. `onSiteDay` drops colleagues' work: the server's
  `working` list contains it so that others can join.
- Driver: the next address comes from the same order as «Hozir» (`useNextDriverStop`); actions stay in «Hozir»
  ([trips-duty-screens.md](../logistics/trips-duty-screens.md)).
